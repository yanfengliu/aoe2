// Shift-queued construction (spec §8, v0.3.126): place a second foundation
// with Shift held and the SAME villager finishes the first site, then walks
// to the second — AoE2's build chain. A queued placement also keeps the
// placement mode armed so the player can stamp several foundations.

import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { conversionStateCodec, monkTasksCodec, researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_WIDTH, MAP_HEIGHT } from '../../src/game/simulation/prototypeScenario';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';
import { queuedEntityOrdersCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

describe('shift-queued construction', () => {
  it.each(['replace', 'rejected', 'queue'])('a new foundation keeps only deliberate Shift orders (%s)', mode => {
    const b = createSimulationBridge('multi-villager-construction-fixture', { renderProjection: 'on-read' });
    const crew = b.getEconomyState().units.filter(u => u.unitType === 'villager' && u.owner === 1).slice(0, 2);
    expect(crew).toHaveLength(2);
    b.selectUnitsByIds(crew.map(u => u.id));
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(12, 18)).toBe(true);
    b.step(100);
    expect(b.issueMoveCommand(5, 15, { queue: true })).toBe(true);
    b.step(100);
    const before = new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec));
    for (const unit of crew) expect(before.get(unit.id)).toHaveLength(1);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    const accepted = b.confirmBuildingPlacement(mode === 'rejected' ? 12 : 16, 18, { queue: mode === 'queue' });
    expect(accepted).toBe(mode !== 'rejected');
    const savedGame = b.saveGame();
    for (const game of [b, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
      game.step(100);
      const chain = new Map(codecSlotValue(game.saveGame(), queuedEntityOrdersCodec));
      const orders = new Map(codecSlotValue(game.saveGame(), unitCommandsCodec));
      for (const unit of crew) {
        const current = orders.get(unit.id)!;
        if (mode === 'replace') {
          expect(current).toMatchObject({ type: 'build', target: { x: 16, y: 18 } });
          expect(chain.has(unit.id)).toBe(false);
        } else {
          expect(current).toMatchObject({ type: 'build', target: { x: 12, y: 18 } });
          expect(chain.get(unit.id)?.[0]).toEqual(before.get(unit.id)?.[0]);
          if (mode === 'queue') {
            const target = game.getEconomyState().buildings.find(e => e.x === 16 && e.y === 18)!;
            expect(chain.get(unit.id)?.[1]).toMatchObject({ target: { id: target.id } });
          }
        }
      }
    }
  });

  it('lets the crew finish the chosen tree before starting a Shift House', () => {
    const b = createSimulationBridge('shared-gathering-tree-fixture', { renderProjection: 'on-read' });
    const crew = b.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager');
    const tree = b.getEconomyState().resources.find(r => r.resourceType === 'tree' && r.y === 16)!;
    b.selectUnitsByIds(crew.map(u => u.id));
    expect(b.issueContextCommandAtEntity(tree.id)).toBe(true);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(11, 16, { queue: true })).toBe(true);
    b.step(100);
    const site = b.getEconomyState().buildings.find(h => h.buildingType === 'house')!;
    for (const worker of crew) {
      expect(b.world.getComponent(worker.id, 'gatherer')?.targetResourceId).toBe(tree.id);
    }
    let movedOn = false;
    expect(stepBridgeUntil(b, () => {
      const state = b.getEconomyState();
      const house = state.buildings.find(h => h.id === site.id)!;
      if ((house.buildProgressTicks ?? 0) > 0 && state.resources.some(r => r.id === tree.id && r.amount > 0)) movedOn = true;
      return house.isComplete;
    }, { maxSteps: 2000 })).toBe(true);
    expect(movedOn).toBe(false);
    expect(b.getEconomyState().resources.every(r => r.id !== tree.id || !r.amount)).toBe(true);
  });

  it('does not charge for a Shift House when no builder has room in the chain', () => {
    const b = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const crew = b.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager');
    b.selectUnitsByIds([crew[0]!.id]);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(10, 14)).toBe(true);
    for (let i = 0; i < 8; i++) expect(b.issueMoveCommand(5, 15 + i, { queue: true })).toBe(true);
    b.step(100);
    const stock = b.getHudState().playerResources.wood;
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(13, 14, { queue: true })).toBe(false);
    b.step(100);
    expect(b.getHudState().playerResources.wood).toBe(stock);
    expect(b.getEconomyState().buildings.filter(h => h.buildingType === 'house')).toHaveLength(1);
    b.selectUnitsByIds(crew.map(u => u.id));
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(13, 14, { queue: true })).toBe(true);
    b.step(100);
    const chain = new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec));
    expect(chain.get(crew[0]!.id)).toHaveLength(8);
    const orders = new Map(codecSlotValue(b.saveGame(), unitCommandsCodec));
    for (const worker of crew.slice(1)) {
      expect(orders.get(worker.id)).toMatchObject({ type: 'build', target: { x: 13, y: 14 } });
    }
  });

  it('keeps a queued House behind a walk and skips it when another worker finishes first', () => {
    const b = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const [worker, helper] = b.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager');
    b.selectUnitsByIds([worker!.id]);
    expect(b.issueMoveCommand(4, 35)).toBe(true);
    expect(b.issueMoveCommand(21, 35, { queue: true })).toBe(true);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(10, 14, { queue: true })).toBe(true);
    b.step(100);
    const building = b.getEconomyState().buildings.find(u => u.buildingType === 'house')!;
    const order = () => new Map(codecSlotValue(b.saveGame(), unitCommandsCodec)).get(worker!.id);
    expect(order()?.type).toBe('move');
    expect(b.issueMoveCommand(24, 35, { queue: true })).toBe(true);
    b.selectUnitsByIds([helper!.id]);
    expect(b.issueContextCommandAtEntity(building.id)).toBe(true);
    expect(stepBridgeUntil(b, () => b.getEconomyState().buildings.some(h => h.id === building.id && h.isComplete), { maxSteps: 405 })).toBe(true);
    // A context click on this finished building would turn the worker
    // around. A queued construction must advance to the later stop.
    const passed = stepBridgeUntil(b, () => {
      const p = b.world.getComponent(worker!.id, 'position');
      return p?.x === 24 && p.y === 35;
    }, { maxSteps: 500 });
    expect(passed).toBe(true);
    expect(new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec)).has(worker!.id)).toBe(false);
  });

  it.each(['Stop', 'move'])('makes room for a new site after %s before the next tick', change => {
    const b = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const worker = b.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
    b.selectUnitsByIds([worker.id]);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(10, 14)).toBe(true);
    for (let i = 0; i < 8; i++) expect(b.issueMoveCommand(5, 15 + i, { queue: true })).toBe(true);
    b.step(100);
    expect(change === 'Stop' ? b.issueStop() : b.issueMoveCommand(7, 19)).toBe(true);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(13, 14, { queue: true })).toBe(true);
    const savedGame = b.saveGame();
    for (const game of [b, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
      game.step(100);
      const house = game.getEconomyState().buildings.find(h => h.x === 13 && h.buildingType === 'house')!;
      const order = new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(worker.id);
      if (change === 'Stop') expect(order?.buildingRef?.id).toBe(house.id);
      else {
        expect(order?.type).toBe('move');
        const jobs = new Map(codecSlotValue(game.saveGame(), queuedEntityOrdersCodec)).get(worker.id);
        expect(jobs).toMatchObject([{ target: { id: house.id }, build: true }]);
      }
    }
  });

  it('rechecks capacity before spending when the eighth and ninth stops arrive in one tick', () => {
    const b = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const worker = b.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
    b.selectUnitsByIds([worker.id]);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(10, 14)).toBe(true);
    for (let i = 0; i < 7; i++) expect(b.issueMoveCommand(5, 15 + i, { queue: true })).toBe(true);
    b.step(100);
    const stock = b.getHudState().playerResources.wood;
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(13, 14, { queue: true })).toBe(true);
    expect(b.confirmBuildingPlacement(10, 17, { queue: true })).toBe(true);
    b.step(100);
    expect(b.getEconomyState().buildings.filter(h => h.buildingType === 'house').map(h => h.x)).toEqual([10, 13]);
    expect(b.getHudState().playerResources.wood).toBe(stock - 25);
    const chain = new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec));
    expect(chain.get(worker.id)).toHaveLength(8);
  });

  it.each(['approach', 'on site', 'chain', 'mill'])('leaves a captured foundation during %s', where => {
    const seed = 'construction-under-conversion';
    const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
    const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
      seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
      starts: [
        { owner: 1, townCenter: { x: 8, y: 8 }, disableAi: true },
        { owner: 2, townCenter: { x: 30, y: 24 }, disableAi: true },
      ],
      spawns: [
        ownedSpawn('town-center', 1, 8, 8, { vision: 10 }),
        ownedSpawn('villager', 1, where === 'on site' ? 12 : 6, 14, { vision: 8 }),
        ownedSpawn('villager', 1, 15, 14, { vision: 8 }),
        gaiaSpawn('berry-bush', 11, 18, { amount: 125 }),
        ownedSpawn('monk', 2, 13, 16, { vision: 9 }),
        ownedSpawn('town-center', 2, 30, 24, { vision: 5 }),
      ],
    } }).saveGame();
    const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
    const [worker, helper] = b.getEconomyState().units.filter(u => u.unitType === 'villager');
    const monk = b.getEconomyState().units.find(u => u.unitType === 'monk')!.id;
    b.selectUnitsByIds([worker!.id]);
    if (where === 'chain' || where === 'mill') {
      expect(b.beginBuildingPlacement(where === 'mill' ? 'mill' : 'house')).toBe(true);
      expect(b.confirmBuildingPlacement(10, 14)).toBe(true);
    }
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(13, 14, { queue: true })).toBe(true);
    if (where !== 'mill') expect(b.confirmBuildingPlacement(16, 14, { queue: true })).toBe(true);
    b.step(100);
    const house = b.getEconomyState().buildings.find(h => h.x === 13)!;
    b.selectUnitsByIds([helper!.id]);
    expect(b.issueContextCommandAtEntity(house.id)).toBe(true);
    expect(stepBridgeUntil(b, () => (b.getEconomyState().buildings.find(h => h.id === house.id)?.buildProgressTicks ?? 0) > 0,
      { maxSteps: 25 })).toBe(true);
    expect(b.issueStop()).toBe(true);
    b.step(100);

    const pending = b.saveGame();
    const state = worldStateOf(pending);
    state[researchedTechnologiesCodec.slot] = [[2, ['redemption']]];
    state[monkTasksCodec.slot] = [[monk, { kind: 'convert', targetEntityRef: b.world.getEntityRef(house.id) }]];
    state[conversionStateCodec.slot] = [[house.id, { byOwner: 2, progress: 49 }]];
    const game = createSimulationBridge(seed, { savedGame: pending, renderProjection: 'on-read' });
    game.step(100);
    const captured = () => game.getEconomyState().buildings.find(h => h.id === house.id)!;
    expect(captured().owner).toBe(2);
    const progress = captured().buildProgressTicks;
    const finish = () => where === 'mill'
      ? game.world.getComponent(worker!.id, 'gatherer')?.task === 'gathering'
      : game.getEconomyState().buildings.some(h => h.x === 16 && h.isComplete);
    const finished = stepBridgeUntil(game, finish, { maxSteps: 1050 });
    expect(captured().buildProgressTicks).toBe(progress);
    expect(finished).toBe(true);
  });

  it('chains the second site after the first completes, one builder', () => {
    const bridge = createSimulationBridge('single-villager-construction-fixture');
    const villager = bridge
      .getRenderState()
      .entities.find((e) => e.kind === 'unit' && e.entityType === 'villager');
    if (!villager) throw new Error('no villager');
    expect(bridge.selectUnitsByIds([villager.id])).toBe(true);
    expect(bridge.beginBuildingPlacement('house')).toBe(true);
    // Shift held on BOTH placements, as in AoE2: mode stays armed throughout.
    // Both sites are on explored ground: DE refuses a foundation on ground
    // wholly unexplored (hotfix 45185, spec §12.1, work 122).
    expect(bridge.confirmBuildingPlacement(12, 12, { queue: true })).toBe(true);
    expect(bridge.getPlacementPreview(12, 15)).not.toBeNull();
    expect(bridge.confirmBuildingPlacement(12, 15, { queue: true })).toBe(true);
    bridge.step(100);
    // MECHANISM: the builder's command carries the queued site.
    const rows = (bridge.world.getState('aoe2.unitCommands') ?? []) as ReadonlyArray<
      [number, { type?: string; queuedBuildRefs?: unknown[] }]
    >;
    const cmd = new Map(rows).get(villager.id);
    expect(cmd?.type).toBe('build');
    expect(cmd?.queuedBuildRefs).toHaveLength(1);

    const bothDone = stepBridgeUntil(
      bridge,
      () => {
        const houses = bridge
          .getEconomyState()
          .buildings.filter((b) => b.buildingType === 'house' && b.isComplete);
        return houses.length >= 2;
      },
      { maxSteps: 6000 },
    );
    expect(bothDone, 'the villager never finished both queued houses').toBe(true);
  });

  // Work 122, review finding 10: when a site goes before its builders reach it
  // — deleted, destroyed, or cancelled by the start check over ground the fog
  // hid — every one of them goes on down the chain, not only the one that
  // found it gone first.
  it('a site removed before its builders arrive sends every one of them to the next site', () => {
    const bridge = createSimulationBridge('multi-villager-construction-fixture');
    const villagers = bridge.getEconomyState().units
      .filter((unit) => unit.owner === 1 && unit.unitType === 'villager')
      .slice(0, 2);
    expect(villagers).toHaveLength(2);
    expect(bridge.selectUnitsByIds(villagers.map((villager) => villager.id))).toBe(true);
    expect(bridge.beginBuildingPlacement('house')).toBe(true);
    const first = { x: 12, y: 18 };
    const second = { x: 16, y: 18 };
    expect(bridge.confirmBuildingPlacement(first.x, first.y, { queue: true })).toBe(true);
    expect(bridge.confirmBuildingPlacement(second.x, second.y, { queue: true })).toBe(true);
    bridge.step(100);
    const commands = () => new Map((bridge.world.getState('aoe2.unitCommands') ?? []) as ReadonlyArray<
      [number, { type?: string; target?: { x: number; y: number }; queuedBuildRefs?: unknown[] }]
    >);
    for (const villager of villagers) {
      const command = commands().get(villager.id);
      expect(command?.type, `villager ${villager.id} is not building`).toBe('build');
      expect(command?.target, `villager ${villager.id} is not on its way to the first site`).toEqual(first);
      expect(command?.queuedBuildRefs, `villager ${villager.id} has no chain`).toHaveLength(1);
    }
    // The first site goes before either builder reaches it.
    expect(bridge.selectEntityAtCell(first.x, first.y)).toBe(true);
    expect(bridge.deleteSelectedEntity()).toBe(true);
    bridge.step(100);
    bridge.step(100);
    for (const villager of villagers) {
      const command = commands().get(villager.id);
      expect(command?.type, `villager ${villager.id} dropped its chain`).toBe('build');
      expect(command?.target, `villager ${villager.id} is not on its way to the second site`).toEqual(second);
    }
  });

  it('a queued confirm keeps placement mode armed; a plain confirm ends it', () => {
    const bridge = createSimulationBridge('single-villager-construction-fixture');
    const villager = bridge
      .getRenderState()
      .entities.find((e) => e.kind === 'unit' && e.entityType === 'villager');
    if (!villager) throw new Error('no villager');
    bridge.selectUnitsByIds([villager.id]);
    bridge.beginBuildingPlacement('house');
    expect(bridge.confirmBuildingPlacement(12, 12, { queue: true })).toBe(true);
    // Still armed: the preview still answers.
    expect(bridge.getPlacementPreview(16, 12)).not.toBeNull();
    expect(bridge.confirmBuildingPlacement(16, 12)).toBe(true);
    expect(bridge.getPlacementPreview(20, 12)).toBeNull();
  });
});
