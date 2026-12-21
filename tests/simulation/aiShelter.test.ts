import { describe, expect, it, vi } from 'vitest';

import {
  aiStatesCodec, buildingHealthStatesCodec, garrisonedByBuildingCodec, playerResourcesCodec, unitCommandsCodec,
} from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { findBaseSighting } from '../../src/game/simulation/bridge/systems/aiSystem';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { observeBuilderOrders } from './builderWalkProbe';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

const home = { x: 20, y: 12 };
// From (21.5,13.5), x=29 is eight cells away and x=30 is nine.
// Both cells are visible. The old outer point at x=28 is now inside.
const outer = { x: 30, y: 14 };
const near = { x: 26, y: 14 };

// More workers than places, most several cells away. A second decision
// comes while the first group is still walking across open grass.
function village(visitors = [near], detour = false, civilization = 'Britons', boar = false, archer = false) {
  const seed = 'shelter';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 48, y: 28 }, disableAi: true },
      { owner: 2, townCenter: home, difficulty: 'standard',
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 48, 28, { vision: 4 }),
      ownedSpawn('town-center', 2, home.x, home.y, { vision: 9 }),
      ...(archer ? [ownedSpawn('archer', 1, 47, 24, { vision: 9 })] : []),
      ...(boar ? [gaiaSpawn('boar', 22, 19, { amount: 340 })] : []),
      ...visitors.map(v => ownedSpawn('villager', 1, v.x, v.y, { vision: 4 })),
      ...(detour ? [
        ...Array.from({ length: 13 }, (_, i) => ownedSpawn('stone-wall', 2, 15, 6 + i, { vision: 2 })),
        ownedSpawn('villager', 2, 11, 12, { vision: 4 }),
      ] : Array.from({ length: 18 }, (_, i) =>
        ownedSpawn('villager', 2, 20 + (i % 6), 8 + Math.floor(i / 6), { vision: 4 }))),
    ],
  };
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', {
    scenario, civilizationsByOwner: new Map([[2, civilization]]),
  }).saveGame();
  const bridge = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const town = bridge.getEconomyState().buildings.find(b => b.owner === 2)!;
  const read = () => {
    const saved = bridge.saveGame();
    const state = new Map(codecSlotValue(saved, aiStatesCodec)).get(2)!;
    const inside = new Map(codecSlotValue(saved, garrisonedByBuildingCodec)).get(town.id) ?? [];
    const onWay = codecSlotValue(saved, unitCommandsCodec).filter(([, c]) =>
      c.type === 'garrison' && c.buildingRef?.id === town.id);
    return { state, onWay, inside, total: inside.length + onWay.length };
  };
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) bridge.step(100);
    return read();
  };
  function endRaid() {
    const visitor = bridge.getEconomyState().units.find(u => u.owner === 1 && u.x === near.x)!;
    bridge.world.runMaintenance(() => bridge.world.setPosition(visitor.id, { x: 46, y: 25 }));
  }
  return { bridge, advance, town, endRaid };
}

describe('computer shelter orders', () => {
  it.each([false, true])('releases a full shelter after a raid even if an outside worker takes one hit (hit=%s)', hit => {
    const { bridge, advance, endRaid } = village([near], false, 'Britons', false, true);
    expect(advance(2).total).toBe(15);
    endRaid();
    const full = advance(98);
    expect(full.inside).toHaveLength(15);
    const units = bridge.getEconomyState().units;
    const exposed = units.find(u => u.owner === 2 && u.x === 25 && u.y === 10)!;
    const shooter = units.find(u => u.unitType === 'archer')!;
    if (hit) {
      bridge.world.runMaintenance(() => bridge.world.setPosition(shooter.id, { x: 29, y: 10 }));
      advance(1);
      expect(bridge.selectEntityById(shooter.id)).toBe(true);
      expect(bridge.issueContextCommandAtEntity(exposed.id)).toBe(true);
      for (let i = 0; i < 37 && bridge.getEntityHealth(exposed.id)?.currentHp === 25; i++) bridge.step(100);
      expect(bridge.getEntityHealth(exposed.id)?.currentHp).toBeLessThan(25);
      expect(bridge.getRecentPlayerHits().filter(h => h.targetId === exposed.id)).toHaveLength(1);
      expect(bridge.deleteSelectedEntity()).toBe(true);
      const after = advance(1);
      expect(after.inside).toEqual(full.inside);
      expect(after.inside).not.toContain(exposed.id);
    }
    const clear = advance(152 - bridge.world.tick);
    expect(clear.state.lastEnemySightingTick).toBe(0);
    expect.soft(clear.total).toBe(0);
    expect(advance(120).total).toBe(0);
  });

  it.each([false, true])('keeps the wounded responder when releasing the earlier crew (at door=%s)', atDoor => {
    const { bridge, advance, endRaid, town } = village([near], false, 'Teutons', false, true);
    const units = bridge.getEconomyState().units;
    const exposed = units.find(u => u.owner === 2 && u.x === 25 && u.y === 10)!;
    const shooter = units.find(u => u.unitType === 'archer')!;
    bridge.world.runMaintenance(() => bridge.world.setPosition(exposed.id, { x: 34, y: 10 }));
    expect(advance(2).total).toBe(17);
    endRaid();
    // The original alarm no longer recruits anyone at the next decision.
    expect(advance(68).total).toBe(17);
    bridge.world.runMaintenance(() => {
      if (atDoor) {
        // Set up a 19-quarter-cell walk. The last step comes between
        // deciding who can leave and actually opening the doors.
        bridge.world.setPosition(exposed.id, { x: 29, y: 12 });
        const start = bridge.world.getComponent(exposed.id, 'unitTransform')!;
        bridge.world.setComponent(exposed.id, 'unitTransform', {
          ...start, fineX: 116, fineY: 49, moveCarryHundredths: 20,
        });
        bridge.world.setPosition(shooter.id, { x: 33, y: 12 });
      } else {
        bridge.world.setPosition(exposed.id, { x: 25, y: 10 });
        bridge.world.setPosition(shooter.id, { x: 29, y: 10 });
      }
    });
    advance(1);
    expect(bridge.selectEntityById(shooter.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(exposed.id)).toBe(true);
    for (let i = 0; i < 18 && bridge.getEntityHealth(exposed.id)?.currentHp === 25; i++) bridge.step(100);
    expect(bridge.getEntityHealth(exposed.id)?.currentHp).toBeLessThan(25);
    expect(bridge.getRecentPlayerHits().filter(h => h.targetId === exposed.id)).toHaveLength(1);
    expect(bridge.deleteSelectedEntity()).toBe(true);
    const before = advance(150 - bridge.world.tick);
    expect(before.inside).toHaveLength(atDoor ? 17 : 18);
    expect(before.onWay.map(([id]) => id)).toEqual(atDoor ? [exposed.id] : []);
    const decision = advance(1);
    expect(decision.state.lastEnemySightingTick).toBe(0);
    expect(decision.inside).toHaveLength(18);
    expect(decision.inside).toContain(exposed.id);
    const savedGame = bridge.saveGame();
    const loaded = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (const game of [bridge, loaded]) {
      const inside = () => new Map(codecSlotValue(game.saveGame(), garrisonedByBuildingCodec)).get(town.id) ?? [];
      game.step(100);
      expect.soft(inside()).toEqual([exposed.id]);
      for (let i = 0; i < 90; i++) game.step(100);
      expect(inside()).toHaveLength(0);
    }
  });

  it('keeps loads through automatic raid cover until a normal delivery', () => {
    const { bridge, advance } = village();
    const workers = bridge.getEconomyState().units.filter(u => u.unitType === 'villager' && u.owner === 2);
    for (const { id } of workers) {
      Object.assign(bridge.world.getComponent(id, 'gatherer')!, { carriedAmount: 3, carriedResource: 'stone' });
    }
    const { inside } = advance(120);
    expect(inside).toHaveLength(15);
    // The other three can finish a delivery outside.
    const stock = bridge.getEconomyState().playerResources[2]!.stone;
    expect(stock).toBe((workers.length - inside.length) * 3);
    for (const id of inside) {
      expect(bridge.world.getComponent(id, 'gatherer')).toMatchObject({ carriedAmount: 3, carriedResource: 'stone' });
    }
  });

  it('keeps the workforce out of a repair deadlock when the shelter is damaged and wood runs out', () => {
    const { bridge, town } = village();
    const savedGame = bridge.saveGame();
    const buildings = codecSlotValue(savedGame, buildingHealthStatesCodec);
    const health = new Map(buildings).get(town.id)!;
    health.currentHp -= 500;
    worldStateOf(savedGame)[buildingHealthStatesCodec.slot] = buildings;
    const live = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    expect(live.getEntityHealth(town.id)?.currentHp).toBe(health.currentHp);
    expect(live.getEconomyState().playerResources[2]?.wood).toBe(0);
    for (let tick = 0; tick < 100; tick++) live.step(100);
    const after = live.saveGame();
    const orders = codecSlotValue(after, unitCommandsCodec);
    expect(orders.filter(([, c]) => c.type === 'repair')).toHaveLength(0);
    const inside = new Map(codecSlotValue(after, garrisonedByBuildingCodec)).get(town.id) ?? [];
    const travelling = orders.filter(([, c]) => c.type === 'garrison' && c.buildingRef?.id === town.id);
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.length + travelling.length).toBe(15);

    // An older recording with this command must reproduce the old repair.
    const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
    const old = createWorld(savedGame.seed, map, asSchema2Blob(savedGame), 'replay');
    const worker = bridge.getEconomyState().units.find(u => u.owner === 2 && u.unitType === 'villager')!.id;
    expect(old.world.submitWithResult('unit.contextAtEntity', {
      unitId: worker, targetEntityId: town.id, garrison: true,
    }).accepted).toBe(true);
    old.world.step();
    const historic = new Map(codecSlotValue(old.saveGame(), unitCommandsCodec));
    expect(historic.get(worker)?.type).toBe('repair');
  });

  it.each([[13, 0], [14, 15], [28, 15], [29, 15], [30, 0]])(
    'sets the same boundary eight cells either side of the centre at x=%i', (x, places) => {
      const { bridge, advance } = village([{ x, y: 14 }]);
      expect(bridge.isCellVisibleForOwner(2, x, 14)).toBe(true);
      expect(advance(2).total).toBe(places);
    },
  );

  it('sees the raid inside the alarm radius even with an earlier distant visitor', () => {
    const { bridge, advance } = village([outer, near]);
    const { state, total } = advance(2);
    expect(bridge.isCellVisibleForOwner(2, outer.x, outer.y)).toBe(true);
    expect(state.lastEnemySightingPosition).toEqual(near);
    expect(total).toBe(15);
  });

  it('keeps the distant sighting without sounding an alarm when the nearer visitor is hidden', () => {
    const { bridge, town } = village([outer, near]);
    const visible = { isVisible: (_owner: unknown, x: number) => x === outer.x };
    expect(findBaseSighting(bridge.world, visible, 2, town.id, home)).toEqual(outer);
    const result = village([outer]).advance(2);
    expect(result.state.lastEnemySightingPosition).toEqual(outer);
    expect(result.total).toBe(0);
  });

  it('lets workers out after four quiet intervals even with a distant enemy still visible', () => {
    const outside = { x: 30, y: 14 };
    const { advance, endRaid } = village([near, outside]);
    expect(advance(2).total).toBe(15);
    endRaid();
    expect(advance(120).inside.length).toBeGreaterThan(0);
    const clear = advance(30);
    expect(clear.state.lastEnemySightingPosition).toEqual(outside);
    expect(clear.total).toBe(0);
  });

  it('ends a long walk to safety on the all-clear even if nobody has made it inside yet', () => {
    const { advance, endRaid } = village([near], true);
    expect(advance(2).onWay).toHaveLength(1);
    endRaid();
    expect(advance(120).onWay).toHaveLength(1);
    expect(advance(30).total).toBe(0);
  });

  it('keeps the inbound worker on shelter duty through a funded building decision', () => {
    const { bridge, advance, endRaid } = village([near], true);
    expect(advance(2).onWay).toHaveLength(1);
    endRaid();
    expect(advance(88).onWay).toHaveLength(1);
    const savedGame = bridge.saveGame();
    if (!('state' in savedGame.worldSnapshot)) throw new Error('Missing game state');
    const stock = new Map(codecSlotValue(savedGame, playerResourcesCodec));
    stock.set(2, { ...stock.get(2)!, wood: 600, stone: 400 });
    savedGame.worldSnapshot.state[playerResourcesCodec.slot] = playerResourcesCodec.serialize(stock);
    const funded = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    const orders = observeBuilderOrders(funded);
    for (let i = 0; i < 33; i++) funded.step(100);
    expect(orders).toHaveLength(0);
    const commands = new Map(codecSlotValue(funded.saveGame(), unitCommandsCodec));
    expect([...commands.values()].some(c => c.type === 'garrison')).toBe(true);
    for (let i = 0; i < 90; i++) funded.step(100);
    expect(orders.length).toBeGreaterThan(0);
  });

  it('never gives the only worker both a Dock and an alarm order', () => {
    const game = createSimulationBridge('ai-ferry-train-fixture');
    const { buildings, units } = game.getEconomyState();
    const dock = buildings.find(b => b.owner === 2 && b.buildingType === 'dock')!;
    const visitor = units.find(u => u.owner === 1 && u.unitType === 'villager')!;
    const worker = units.find(u => u.owner === 2 && u.unitType === 'villager')!;
    game.world.runMaintenance(() => {
      game.world.destroyEntity(dock.id);
      game.world.setPosition(visitor.id, { x: 44, y: 17 });
    });
    const orders = observeBuilderOrders(game);
    for (let i = 0; i < 2; i++) game.step(100);
    expect(orders).toHaveLength(0);
    const commands = new Map(codecSlotValue(game.saveGame(), unitCommandsCodec));
    expect(commands.get(worker.id)?.type).toBe('garrison');
  });

  it('keeps a requested hunt from replacing the alarm on the same decision', () => {
    const { bridge, advance, town } = village([near], false, 'Britons', true);
    const calls = vi.spyOn(bridge.pendingCommands, 'push');
    advance(2);
    const orders = calls.mock.calls.flat().filter(c => c.type === 'unit.contextAtEntity');
    const sheltered = orders.filter(c => c.data.targetEntityId === town.id);
    const ids = new Set(sheltered.map(c => c.data.unitId));
    expect(ids.size).toBe(15);
    expect(orders.filter(c => ids.has(c.data.unitId))).toHaveLength(15);
  });

  it('uses the extra places in a Teuton Town Center', () => {
    const { advance } = village([near], false, 'Teutons');
    expect(advance(2).total).toBe(18);
    expect(advance(30).total).toBe(18);
  });

  it('keeps the original scan order in historical replays', () => {
    const { bridge, town } = village([outer, near]);
    const visible = { isVisible: () => true };
    expect(findBaseSighting(bridge.world, visible, 2, town.id, home, new Map(), true)).toEqual(outer);
  });

  it('counts the villagers still walking to this building on subsequent decisions', () => {
    const { advance } = village();
    const first = advance(2);
    expect(first.total).toBe(15);
    expect(first.onWay.length).toBeGreaterThan(0);
    const next = advance(30);
    expect(next.state.lastDecisionTick).toBeGreaterThan(first.state.lastDecisionTick);
    expect(next.onWay.length).toBeGreaterThan(0);
    expect(next.total).toBe(15);
  });
});
