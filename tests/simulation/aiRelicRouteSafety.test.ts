import type { Position } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';
import * as stateFactory from '../../src/game/simulation/bridge/bridgeState';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { lastSeenStaticCodec, monkCarriedRelicCodec, relicsInMonasteryCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createMovementPlanOps } from '../../src/game/simulation/bridge/movementPlanOps';
import { createUnitRangeReach } from '../../src/game/simulation/bridge/unitRangeReach';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob, worldStateOf } from './saveBlobTestUtils';

interface Trip {
  x?: number;
  houseX?: number;
  start?: number;
  pair?: boolean;
  vision?: number;
  alternate?: boolean;
  human?: boolean;
  seatOne?: boolean;
  view?: 'known' | 'hidden' | 'team' | 'allied' | 'foundation';
  unit?: 'monk' | 'missionary';
}

// The house sees the relic at 28,17 but stops short of the Castle.
// The distant lookout can add that missing information for either ally.
function journey({
  start = 13, pair = false, vision = 4, x = 28, houseX = 36, alternate = false,
  human = false, seatOne = false, view = 'known', unit = 'monk',
}: Trip = {}) {
  const seed = 'through-the-pass';
  const owner = human || seatOne ? 1 : 2, foe = owner === 1 ? 2 : 1;
  const map = () => new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: foe, townCenter: { x: 51, y: 3 }, team: 1, disableAi: true },
      { owner, townCenter: { x: 3, y: 26 }, team: 2, startingAge: 'castle-age', disableAi: human, forceAi: seatOne,
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 48, y: 30 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', foe, 51, 3),
      ownedSpawn('town-center', owner, 3, 26),
      ownedSpawn('town-center', 3, 48, 30),
      ownedSpawn('castle', view === 'allied' ? 3 : foe, 23, 16, { vision: 9, unstartedFoundation: view === 'foundation' }),
      ownedSpawn('monastery', owner, 4, 14),
      ownedSpawn(unit, owner, start, 17, { vision }),
      ...(pair ? [ownedSpawn('monk', owner, start, 18, { vision: 4 })] : []),
      ownedSpawn('house', owner, houseX, 17, { vision: 9 }),
      ownedSpawn('house', view === 'team' ? 3 : owner, 7, 4, { vision: view === 'hidden' ? 3 : 35 }),
      gaiaSpawn('relic', x, 17, { amount: 0 }),
      ...(alternate ? [gaiaSpawn('relic', 13, 1, { amount: 0 })] : []),
    ],
  };
  const initial = createWorld(seed, map(), undefined, 'live', { scenario }).saveGame();
  const savedGame = { ...initial, worldSnapshot: { ...initial.worldSnapshot, tick: 1_000 } };
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, resources, buildings } = game.getEconomyState();
  const monk = units.find(u => u.unitType === unit)!.id;
  const home = buildings.find(b => b.buildingType === 'monastery')!.id;
  const relic = resources.find(r => r.x === x)!.id;
  const other = resources.find(r => r.y === 1)?.id;
  const legacy = () => createWorld(seed, map(), asSchema2Blob(savedGame), 'replay');
  return { game, monk, relic, other, home, legacy };
}

type Bridge = ReturnType<typeof createSimulationBridge>;
function assignments(game: Pick<Bridge, 'pendingCommands'>) {
  return game.pendingCommands.flatMap(order => order.type === 'monk.contextAtEntity'
    ? [(order.data as { targetEntityId: number }).targetEntityId] : []);
}

describe('collectors under enemy fire', () => {
  it.each(['known', 'team'] as const)('passes a guarded relic for a reachable one with %s sight', view => {
    const { game, other } = journey({ alternate: true, view });
    expect(other).toBeDefined();
    game.step(100);
    expect(assignments(game)).toEqual([other]);
  });

  it.each(['hidden', 'allied', 'foundation'] as const)('does not infer enemy fire from a %s Castle', view => {
    const { game, relic } = journey({ view });
    game.step(100);
    expect(assignments(game)).toEqual([relic]);
  });

  it('leaves earlier recordings and direct player orders in control', () => {
    const { legacy, relic } = journey();
    const history = legacy();
    history.world.step();
    expect(assignments(history)).toEqual([relic]);
    const human = journey({ human: true });
    human.game.selectUnitsByIds([human.monk]);
    expect(human.game.issueContextCommandAtEntity(human.relic)).toBe(true);
    let furthest = 13;
    for (let t = 0; t < 60; t++) {
      human.game.step(100);
      const position = human.game.world.getComponent<Position>(human.monk, 'position');
      if (position) furthest = Math.max(furthest, position.x);
    }
    expect(furthest).toBeGreaterThan(13);
  });

  it.each([
    { x: 33, unit: 'missionary' },
    { x: 34, unit: 'monk' },
  ] as const)('refuses a relic at ($x,17) beyond contact for a $unit on safe ground', ({ x, unit }) => {
    // Even with (36,17) open, the old four-cell pickup would reach across the firing line.
    const { game } = journey({ x, unit, houseX: 37 });
    game.step(100);
    expect(assignments(game)).toEqual([]);
  });

  it.each(['monk', 'missionary'] as const)('sends a %s only when the House leaves the safe edge clear', unit => {
    // The Castle guards through x=35 in this row. Only (36,17) touches
    // the relic from safe ground. Move just the House to open that cell.
    const blocked = journey({ x: 35, unit, houseX: 36 });
    blocked.game.step(100);
    expect(assignments(blocked.game)).toEqual([]);
    const { game, relic } = journey({ x: 35, unit, houseX: 37 });
    game.step(100);
    expect(assignments(game)).toEqual([relic]);
  });

  it.each(['monk', 'missionary'] as const)('takes a %s around the Castle on both legs across a reload', unit => {
    const party = journey({ x: 35, unit, houseX: 37 });
    let { game } = party;
    const { monk, home } = party;
    let reloaded = false, carried = false, returned = false;
    let nearestOut = Infinity, nearestHome = Infinity;
    for (let i = 0; i < 1_800; i++) {
      game.step(100);
      const p = game.world.getComponent<Position>(monk, 'position');
      if (!p) break;
      const gap = Math.max(0, 23 - p.x, p.x - 26) + Math.max(0, 16 - p.y, p.y - 19);
      if (carried) nearestHome = Math.min(nearestHome, gap);
      else nearestOut = Math.min(nearestOut, gap);
      if (p.x >= 22 && !reloaded) {
        game = createSimulationBridge(undefined, { savedGame: game.saveGame(), renderProjection: 'on-read' });
        reloaded = true;
      }
      const key = carried ? relicsInMonasteryCodec.slot : monkCarriedRelicCodec.slot;
      const values = new Map(game.world.getState(key) as [number, number][]);
      if (carried && values.get(home) === 1) {
        // The Monastery occupies (4,14) through (5,15).
        expect(Math.max(0, 4 - p.x, p.x - 5) + Math.max(0, 14 - p.y, p.y - 15)).toBe(1);
        returned = true;
        break;
      }
      if (!carried && values.get(monk) === party.relic) {
        expect(p).toEqual({ x: 36, y: 17 });
        carried = true;
      }
    }
    expect(nearestOut).toBeGreaterThan(9);
    expect(nearestHome).toBeGreaterThan(9);
    expect({ reloaded, carried, returned }).toEqual({ reloaded: true, carried: true, returned: true });
  });

  it.each(['monk', 'missionary'] as const)('walks an exposed idle %s out of range', unit => {
    const { game, monk } = journey({ start: 15, unit });
    game.step(100);
    const escape = game.pendingCommands.find(order => order.type === 'unit.move');
    expect(escape).toMatchObject({ data: { unitId: monk, target: { x: 11, y: 17 } } });
    expect(assignments(game)).toEqual([]);
    for (let t = 0; t < 100; t++) game.step(100);
    expect(game.world.getComponent(monk, 'position')).toEqual({ x: 11, y: 17 });
  });

  it('keeps withdrawing when the first leg leaves sight before it clears the firing line', () => {
    const { game, monk } = journey({ start: 19, vision: 4, view: 'hidden' });
    game.step(100);
    expect(game.pendingCommands.find(order => order.type === 'unit.move'))
      .toMatchObject({ data: { unitId: monk, target: { x: 15, y: 17 } } });
    for (let tick = 0; tick < 160; tick++) {
      game.step(100);
      const at = game.world.getComponent<Position>(monk, 'position');
      if (at && at.x < 14) break;
    }
    expect(game.world.getComponent<Position>(monk, 'position')?.x).toBeLessThan(14);
  });

  it('turns back on a live pickup when the Castle comes into view', () => {
    const { game, monk, relic } = journey({ vision: 9, view: 'hidden' });
    game.step(100);
    expect(assignments(game)).toEqual([relic]);
    let fetching = false, escaped = false;
    for (let t = 0; t < 100; t++) {
      game.step(100);
      const task = (game.world.getState('aoe2.monkTasks') as [number, { kind: string }][] | undefined);
      if (new Map(task).get(monk)?.kind === 'pickup') fetching = true;
      const at = game.world.getComponent<Position>(monk, 'position')!;
      if (fetching && at.x < 13) { escaped = true; break; }
    }
    expect({ fetching, escaped }).toEqual({ fetching: true, escaped: true });
  });

  it('remembers a firing position after retreat and only learns of its loss on seeing the ground', () => {
    const { game, monk, relic } = journey({ vision: 9, view: 'hidden' });
    const castle = game.getEconomyState().buildings.find(b => b.buildingType === 'castle')!.id;
    game.step(100);
    expect(assignments(game)).toEqual([relic]);
    for (let t = 0; t < 120; t++) {
      game.step(100);
      if (game.world.getComponent<Position>(monk, 'position')?.x === 11) break;
    }
    expect(game.world.getComponent<Position>(monk, 'position')?.x).toBe(11);
    const restored = createSimulationBridge(undefined, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (const branch of [game, restored]) {
      for (let tick = 0; tick < 120; tick++) {
        branch.step(100);
        expect(assignments(branch)).toEqual([]);
      }
      expect(branch.selectEntityById(castle)).toBe(true);
      expect(branch.deleteSelectedEntity()).toBe(true);
      for (let tick = 0; tick < 120; tick++) {
        branch.step(100);
        expect(assignments(branch)).toEqual([]);
      }
      expect(branch.world.getComponent(castle, 'building')).toBeUndefined();
      // Cross the old sight line. The tower really is gone and a fresh
      // pickup can now use the ground seen empty by the returning scout.
      expect(branch.world.submitWithResult('unit.move', { unitId: monk, target: { x: 17, y: 17 } }).accepted).toBe(true);
      let resumed = false;
      for (let t = 0; t < 180; t++) {
        branch.step(100);
        if (assignments(branch).includes(relic)) { resumed = true; break; }
      }
      expect(resumed).toBe(true);
    }
  });

  it.each([false, true])('does not open a hidden road when a distant Castle reuses an ID (seat one %s)', seatOne => {
    const { game, monk } = journey({ vision: 9, view: 'hidden', seatOne });
    const owner = seatOne ? 1 : 2;
    const { world } = game;
    const castle = game.getEconomyState().buildings.find(b => b.buildingType === 'castle')!.id;
    const towers = (b: Bridge) => {
      const rows = b.world.getState(lastSeenStaticCodec.slot) as ReturnType<typeof lastSeenStaticCodec.serialize>;
      const memory = lastSeenStaticCodec.deserialize(rows);
      return [...(memory.get(owner)?.values() ?? [])].filter(t => t.entityType === 'castle').map(t => t.position.x).sort((a, b) => a - b);
    };
    for (let t = 0; t < 120; t++) {
      game.step(100);
      if (world.getComponent<Position>(monk, 'position')?.x === 11) break;
    }
    expect(world.getComponent<Position>(monk, 'position')?.x).toBe(11);
    expect(towers(game)).toEqual([23]);
    // Recycle just the ECS identity, keeping the firing profile. The
    // distant House sees the replacement, but nobody sees the old plot.
    const generation = world.getEntityGeneration(castle);
    world.runMaintenance(() => {
      const building = structuredClone(world.getComponent(castle, 'building')!);
      const skin = structuredClone(world.getComponent(castle, 'renderable')!);
      world.destroyEntity(castle);
      const id = world.createEntity();
      expect(id).toBe(castle);
      world.addComponent(id, 'position', { x: 40, y: 17 });
      world.addComponent(id, 'building', building);
      world.addComponent(id, 'renderable', skin);
    });
    expect(world.getEntityGeneration(castle)).not.toBe(generation);
    game.step(100);
    expect(towers(game)).toEqual([23, 40]);
    const restored = createSimulationBridge(undefined, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (const branch of [game, restored]) {
      for (let t = 0; t < 80; t++) {
        branch.step(100);
        expect(assignments(branch)).toEqual([]);
      }
      expect(towers(branch)).toEqual([23, 40]);
      expect(branch.world.submitWithResult('unit.move', { unitId: monk, target: { x: 17, y: 17 } }).accepted).toBe(true);
      for (let t = 0; t < 100; t++) {
        branch.step(100);
        if (towers(branch).length === 1) break;
      }
      expect(towers(branch)).toEqual([40]);
    }
  });

  it('gives simultaneous escapes the same order after recycled IDs and a reload', () => {
    const factory = vi.spyOn(stateFactory, 'createBridgeState');
    try {
      const { game } = journey({ start: 15, pair: true });
      const ids = game.getEconomyState().units.filter(u => u.unitType === 'monk').map(u => u.id).sort((a, b) => a - b);
      expect(ids).toHaveLength(2);
      // A new actor reusing a low ID arrives at the END of this live set.
      // Loading the same world rebuilds it in entity order.
      const created = factory.mock.results.at(-1);
      if (created?.type !== 'return') throw new Error('Expected the live bridge state.');
      const live = created.value.monksByOwner.get(2)!;
      expect([...live]).toEqual(ids);
      live.delete(ids[0]!);
      live.add(ids[0]!);
      const restored = createSimulationBridge(undefined, { savedGame: game.saveGame(), renderProjection: 'on-read' });
      const orders = (b: Bridge) => {
        b.step(100);
        return b.pendingCommands.filter(c => c.type === 'unit.move').map(c => c.data);
      };
      const original = orders(game);
      expect(original).toHaveLength(2);
      expect(orders(restored)).toEqual(original);
    } finally {
      factory.mockRestore();
    }
  });

  it('escapes with the relic and resumes the deposit after a save', () => {
    const { game, monk, relic, home } = journey({ start: 15 });
    const save = game.saveGame();
    worldStateOf(save)[monkCarriedRelicCodec.slot] = [[monk, relic]];
    let party = createSimulationBridge(undefined, { savedGame: save, renderProjection: 'on-read' });
    let delivered = false;
    for (let t = 0; t < 450; t++) {
      party.step(100);
      if (t === 9) party = createSimulationBridge(undefined, {
        savedGame: party.saveGame(), renderProjection: 'on-read',
      });
      const shelves = party.world.getState(relicsInMonasteryCodec.slot) as [number, number][] | undefined;
      if (new Map(shelves).get(home) === 1) { delivered = true; break; }
    }
    expect(delivered).toBe(true);
    expect(party.world.getComponent(monk, 'unit')).toBeDefined();
  });

  it('changes both cached answers in place as the enemy is spotted and lost', () => {
    const { game, monk } = journey();
    const { world } = game;
    let covered = false;
    const cells = new Uint8Array(MAP_WIDTH * MAP_HEIGHT).fill(1);
    const danger = () => covered ? { revision: 7, cells } : undefined;
    const structuralRevision = () => 1;
    const plans = createMovementPlanOps({
      world, mapWidth: MAP_WIDTH, mapHeight: MAP_HEIGHT,
      relicDangerFor: danger, movePathCache: new Map(), structuralRevision,
      isCellPassableForUnit: () => true, isCellPassableForWildlife: () => true,
    });
    const reach = createUnitRangeReach(plans.findUnitRangePlan, structuralRevision, danger);
    const target = { x: 28, y: 17 };
    for (covered of [false, true, false, true]) {
      expect(reach(monk, target, 4, world)).toBe(!covered);
      // Ordinary heals and conversions still use the unrestricted answer.
      expect(plans.findUnitRangePlan(monk, target, 4, world)).not.toBeNull();
    }
  });
});
