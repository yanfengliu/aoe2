import { deepEqualWithPath } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { HumanCommandType } from '../../src/game/simulation/bridge/humanCommandCodec';
import type { PendingCommand } from '../../src/game/simulation/dispatcher';
import type { PlayerResources } from '../../src/game/simulation/types';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { selectOwnedBuildingDirect, selectOwnedUnitDirect, stepBridgeUntil } from './createSimulationBridge.helpers';
import { cloneJson, stateSlot, worldStateOf } from './saveBlobTestUtils';

const SLOT = 'aoe2.pendingHumanCommands';

function paused(seed: string) {
  const bridge = createSimulationBridge(seed, { renderProjection: 'on-read' });
  bridge.setPaused(true);
  return bridge;
}

// Exercise the identical accepted input twice, once through a real JSON
// save/load and once without. Check actual effects as well as the stream,
// since handler completion need not mean an order could still be fulfilled.
function resume(bridge: SimulationBridge, types: HumanCommandType[]) {
  const tick = bridge.world.tick;
  const saved = bridge.saveGame();
  const orders = stateSlot<PendingCommand[]>(saved, SLOT);
  expect(orders.map(({ type }) => type)).toEqual(types);
  const restored = createSimulationBridge(undefined, { savedGame: cloneJson(saved), renderProjection: 'on-read' });
  expect(restored.world.getState(SLOT)).toEqual(orders);
  for (const game of [bridge, restored]) {
    expect(game.world.tick).toBe(tick);
    const executed: string[] = [];
    game.world.onCommandExecution((result) => { if (result.executed) executed.push(result.commandType); });
    game.setPaused(false);
    expect(game.step(100).ticks).toBe(1);
    expect(executed.slice(0, types.length)).toEqual(types);
    expect(game.world.getState(SLOT)).toEqual([]);
  }
  expect(restored.getEconomyState()).toEqual(bridge.getEconomyState());
  expect(deepEqualWithPath(restored.world.serialize(), bridge.world.serialize())).toEqual({ equal: true });
  return restored;
}

type Facade = Extract<keyof SimulationBridge,
  `issue${string}` | `queue${string}` | `setSelection${string}` | `deleteSelected${string}`
  | 'sendTribute' | 'confirmBuildingPlacement'>;

describe('paused human order facades', () => {
  it('no rejected gesture adds any intent', () => {
    const bridge = paused('aoe2-prototype');
    bridge.clearSelection();
    const refused = {
      deleteSelectedEntity: () => bridge.deleteSelectedEntity(),
      deleteSelectedEntities: () => bridge.deleteSelectedEntities(),
      setSelectionStance: () => bridge.setSelectionStance('no-attack'),
      setSelectionFormation: () => bridge.setSelectionFormation('box'),
      issueAttackMoveCommand: () => bridge.issueAttackMoveCommand(9, 9),
      issueAttackGroundCommand: () => bridge.issueAttackGroundCommand(9, 9),
      issuePatrolCommand: () => bridge.issuePatrolCommand(9, 9),
      issueContextCommand: () => bridge.issueContextCommand(9, 9),
      issueContextCommandAtEntity: () => bridge.issueContextCommandAtEntity(-1),
      issueMoveCommand: () => bridge.issueMoveCommand(9, 9),
      issueDropOffResources: () => bridge.issueDropOffResources(),
      issueDropRelic: () => bridge.issueDropRelic(),
      issueStop: () => bridge.issueStop(),
      issueSeekShelter: () => bridge.issueSeekShelter(),
      issueAction: () => bridge.issueAction('ring-town-bell'),
      queueTrainUnit: () => bridge.queueTrainUnit('villager'),
      queueResearch: () => bridge.queueResearch('loom'),
      issueMarketAction: () => bridge.issueMarketAction('buy-food'),
      sendTribute: () => bridge.sendTribute(1, 'gold', 100),
      confirmBuildingPlacement: () => bridge.confirmBuildingPlacement(9, 9),
    } satisfies Record<Facade, () => boolean | number>;
    for (const [name, attempt] of Object.entries(refused)) {
      expect(attempt(), name).toBe(name === 'deleteSelectedEntities' ? 0 : false);
      expect(bridge.world.getState(SLOT), name).toEqual([]);
    }
    expect(worldStateOf(bridge.saveGame())[SLOT]).toEqual([]);
  });

  it('stance, formation, context, attack move and patrol remain in click order', () => {
    const bridge = paused('auto-aggro-idle-militia-in-vision-fixture');
    const unit = findOwnedUnit(bridge, 1, 'militia');
    expect(bridge.selectUnitsByIds([unit.id])).toBe(true);
    expect(bridge.setSelectionStance('no-attack')).toBe(true);
    expect(bridge.setSelectionFormation('box')).toBe(true);
    expect(bridge.issueContextCommand(unit.x, unit.y + 4)).toBe(true);
    expect(bridge.issueAttackMoveCommand(unit.x + 3, unit.y)).toBe(true);
    expect(bridge.issuePatrolCommand(unit.x + 6, unit.y)).toBe(true);
    const game = resume(bridge, ['unit.stance', 'unit.formation', 'unit.context', 'unit.attackMove', 'unit.patrol']);
    expect(game.world.getState('aoe2.unitStances')).toContainEqual([unit.id, 'no-attack']);
    expect(game.world.getState('aoe2.unitFormations')).toContainEqual([unit.id, 'box']);
    expect(game.world.getState('aoe2.patrolRoutes')).toMatchObject([[unit.id, { b: { x: unit.x + 6, y: unit.y } }]]);
  });

  it('a bombardment keeps the chosen cell', () => {
    const bridge = paused('mangonel-vs-clustered-infantry-fixture');
    expect(selectOwnedUnitDirect(bridge, 1, 'mangonel')).toBe(true);
    expect(bridge.issueAttackGroundCommand(16, 12)).toBe(true);
    const game = resume(bridge, ['unit.attackGround']);
    expect(game.getDebugSnapshot().unitPaths).toContainEqual(expect.objectContaining({
      commandType: 'attack-ground', toX: 16, toY: 12,
    }));
  });

  it('shift adds an entity order behind the current gather order', () => {
    const bridge = paused('queued-orders-fixture');
    const { resources } = bridge.getEconomyState();
    const bush = resources.find(({ x, y }) => x === 13 && y === 12)!;
    const tree = resources.find(({ x, y }) => x === 12 && y === 14)!;
    expect(selectOwnedUnitDirect(bridge, 1, 'villager')).toBe(true);
    expect(bridge.issueContextCommandAtEntity(bush.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
    expect(bridge.world.getState(SLOT)).toMatchObject([
      { data: { targetEntityId: bush.id, queue: false } },
      { data: { targetEntityId: tree.id, queue: true } },
    ]);
    resume(bridge, ['unit.contextAtEntity', 'unit.contextAtEntity']);
  });

  it('the monk route keeps its target', () => {
    const bridge = paused('redemption-buildings-fixture');
    const house = bridge.getEconomyState().buildings.find(({ buildingType }) => buildingType === 'house')!;
    expect(selectOwnedUnitDirect(bridge, 1, 'monk')).toBe(true);
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    const game = resume(bridge, ['monk.contextAtEntity']);
    expect(game.world.getState('aoe2.monkTasks')).toHaveLength(1);
    game.setPaused(true);
    expect(selectOwnedUnitDirect(game, 1, 'monk')).toBe(true);
    expect(game.issueContextCommand(12.5, 19)).toBe(false);
    expect(game.world.getState('aoe2.monkTasks')).toHaveLength(1);
    expect(game.issueMoveCommand(12, 19, { queue: true })).toBe(true);
    expect(game.world.getState('aoe2.monkTasks')).toHaveLength(1);
    expect(game.issueMoveCommand(12, 19)).toBe(true);
    expect(game.world.getState('aoe2.monkTasks')).toEqual([]);
  });

  it('a claimed sheep follows its move after a paused reload', () => {
    const bridge = createSimulationBridge('sheep-ownership-fixture', { renderProjection: 'on-read' });
    const sheep = () => bridge.getEconomyState().resources.find(({ resourceType }) => resourceType === 'sheep')!;
    expect(selectOwnedUnitDirect(bridge, 1, 'scout')).toBe(true);
    expect(bridge.issueMoveCommand(7, 8)).toBe(true);
    expect(stepBridgeUntil(bridge, () => sheep().owner === 1, { maxSteps: 40 })).toBe(true);
    const id = sheep().id;
    bridge.setPaused(true);
    expect(bridge.selectEntityById(id)).toBe(true);
    expect(bridge.issueMoveCommand(4, 9)).toBe(true);
    const game = resume(bridge, ['sheep.move']);
    expect(game.world.getState('aoe2.sheepMoveOrders')).toContainEqual([id, { x: 4, y: 9 }]);
  });

  it('a rally point and bell are separate town center actions', () => {
    const bridge = paused('aoe2-prototype');
    expect(selectOwnedBuildingDirect(bridge, 1, 'town-center')).toBe(true);
    const id = bridge.getSelectionState().selectedEntityId;
    expect(bridge.issueContextCommand(14, 11)).toBe(true);
    expect(bridge.issueAction('ring-town-bell')).toBe(true);
    const game = resume(bridge, ['building.setRallyPoint', 'building.action']);
    expect(game.world.getState('aoe2.rallyPoints')).toContainEqual([id, { x: 14, y: 11 }]);
  });

  it('delete, a now-stale move and a multi-delete do not restore dead units or their paths', () => {
    const bridge = paused('aoe2-prototype');
    const ids = bridge.getEconomyState().units.filter(({ owner }) => owner === 1).map(({ id }) => id).slice(0, 3);
    expect(ids).toHaveLength(3);
    const refs = ids.map((id) => bridge.world.getEntityRef(id)!);
    expect(bridge.selectUnitsByIds([ids[0]!])).toBe(true);
    expect(bridge.deleteSelectedEntity()).toBe(true);
    expect(bridge.issueMoveCommand(12, 12)).toBe(true);
    expect(bridge.selectUnitsByIds(ids.slice(1))).toBe(true);
    expect(bridge.deleteSelectedEntities()).toBe(2);
    const game = resume(bridge, ['entity.delete', 'unit.move', 'entity.delete', 'entity.delete']);
    for (const ref of refs) expect(game.world.isCurrent(ref)).toBe(false);
    expect(game.getDebugSnapshot().unitPaths.some(({ id }) => ids.includes(id))).toBe(false);
  });
});

describe('same-tick purchase races after a paused save', () => {
  it('charges one house on an overlapping placement with multiple builders', () => {
    const bridge = paused('multi-villager-construction-fixture');
    const before = bridge.getEconomyState();
    const ids = before.units.filter((u) => u.owner === 1 && u.unitType === 'villager').slice(0, 2).map(({ id }) => id);
    expect(bridge.selectUnitsByIds(ids)).toBe(true);
    expect(bridge.beginBuildingPlacement('house')).toBe(true);
    expect(bridge.confirmBuildingPlacement(12, 18, { queue: true })).toBe(true);
    expect(bridge.confirmBuildingPlacement(12, 18, { queue: true })).toBe(true);
    expect(bridge.getEconomyState().playerResources).toEqual(before.playerResources);
    const game = resume(bridge, ['building.placeConfirm', 'building.placeConfirm']);
    const after = game.getEconomyState();
    expect(after.playerResources[1]!.wood).toBe(before.playerResources[1]!.wood - 25);
    expect(after.buildings.filter((b) => b.x === 12 && b.y === 18)).toHaveLength(1);
    expect(game.getDebugSnapshot().unitPaths.filter(({ id, commandType }) =>
      ids.includes(id) && commandType === 'build')).toHaveLength(2);
  });

  it('pays only for affordable recruitment, one technology, one sale and one tribute', () => {
    // This passive fixture has two markets, no gatherers and no AI expenditure.
    const initial = paused('trade-route-fixture').saveGame();
    const budget = { food: 50, wood: 100, stone: 130, gold: 100 };
    const resources = stateSlot<Array<[number, PlayerResources]>>(initial, 'aoe2.playerResources');
    Object.assign(new Map(resources).get(1)!, budget);
    const bridge = createSimulationBridge(undefined, { savedGame: initial, renderProjection: 'on-read' });
    bridge.setPaused(true);
    const before = bridge.getEconomyState().playerResources;
    expect(before[1]).toEqual(budget);
    expect(selectOwnedBuildingDirect(bridge, 1, 'town-center')).toBe(true);
    expect(bridge.queueTrainUnit('villager')).toBe(true);
    expect(bridge.queueTrainUnit('villager')).toBe(true);
    expect(bridge.queueResearch('loom')).toBe(true);
    expect(bridge.queueResearch('loom')).toBe(true);
    expect(selectOwnedBuildingDirect(bridge, 1, 'market')).toBe(true);
    expect(bridge.issueMarketAction('sell-wood')).toBe(true);
    expect(bridge.issueMarketAction('sell-wood')).toBe(true);
    expect(bridge.sendTribute(2, 'stone', 100)).toBe(true);
    expect(bridge.sendTribute(2, 'stone', 100)).toBe(true);
    expect(bridge.getEconomyState().playerResources).toEqual(before);
    const game = resume(bridge, [
      'queue.train', 'queue.train', 'queue.research', 'queue.research',
      'market.action', 'market.action', 'tribute.send', 'tribute.send',
    ]);
    const after = game.getEconomyState();
    const tc = after.buildings.find((b) => b.owner === 1 && b.buildingType === 'town-center')!;
    expect(tc.queue).toMatchObject([{ unitType: 'villager' }, { technologyType: 'loom' }]);
    expect(after.playerResources[1]).toEqual({ food: 0, wood: 0, gold: 120, stone: 0 });
    expect(after.playerResources[2]!.stone).toBe(before[2]!.stone + 100);
  });
});
