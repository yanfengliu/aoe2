import { expect, it } from 'vitest';
import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { cloneJson } from './saveBlobTestUtils';

function start(seed: string, paused = true) {
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  game.setPaused(paused);
  return game;
}

const workers = (game: SimulationBridge) => game.getEconomyState().units
  .filter(unit => unit.owner === 1 && unit.unitType === 'villager').map(unit => unit.id);

it.each([true, false])('idle recall between right-clicks keeps both workers on their own jobs (paused %s)', paused => {
  const game = start('queued-orders-fixture', paused);
  const [first, second] = workers(game);
  const { resources } = game.getEconomyState();
  const tree = resources.find(node => node.x === 12 && node.y === 14)!.id;
  const berries = resources.find(node => node.x === 15 && node.y === 12)!.id;
  expect(game.selectUnitsByIds([first!])).toBe(true);
  expect(game.issueContextCommandAtEntity(tree)).toBe(true);
  expect(game.countIdleVillagers()).toBe(1);
  expect(game.getUnitRecallIds('idle-villagers')).toEqual([second]);
  expect(game.selectNextIdleVillager()).toBe(true);
  expect(game.getSelectionState().selectedEntityIds).toEqual([second]);
  expect(game.issueContextCommandAtEntity(berries)).toBe(true);
  expect(game.getUnitRecallIds('idle-villagers')).toEqual([]);
  expect(game.selectNextIdleVillager()).toBe(false);
  expect(game.getSelectionState().selectedEntityIds).toEqual([second]);
  expect(game.world.tick).toBe(0);
  game.setPaused(false);
  expect(game.step(100).ticks).toBe(1);
  expect(game.world.getComponent(first!, 'gatherer')?.targetResourceId).toBe(tree);
  expect(game.world.getComponent(second!, 'gatherer')?.targetResourceId).toBe(berries);
});

it('reserves the whole building crew during a pause and across a saved game', () => {
  const game = start('multi-villager-construction-fixture');
  const ids = workers(game);
  const crew = ids.slice(0, 3);
  expect(game.selectUnitsByIds(crew)).toBe(true);
  expect(game.beginBuildingPlacement('house')).toBe(true);
  expect(game.confirmBuildingPlacement(12, 18, { queue: true })).toBe(true);
  const loaded = createSimulationBridge(undefined, { savedGame: cloneJson(game.saveGame()) });
  for (const b of [game, loaded]) {
    expect(b.getUnitRecallIds('idle-villagers')).toEqual(ids.slice(3));
    expect(b.countIdleVillagers()).toBe(2);
    expect(b.selectNextIdleVillager()).toBe(true);
    expect(b.getSelectionState().selectedEntityId).toBe(ids[3]);
    b.setPaused(false);
    expect(b.step(100).ticks).toBe(1);
    expect(b.getDebugSnapshot().unitPaths.filter(path => path.commandType === 'build' && crew.includes(path.id))).toHaveLength(3);
  }
});

it('skips pending deletion in both idle lists before the engine destroys the units', () => {
  const game = start('queued-orders-fixture');
  const [worker, other] = workers(game);
  const [archer] = game.getUnitRecallIds('military');
  const refs = [worker!, archer!].map(id => game.world.getEntityRef(id)!);
  expect(game.selectUnitsByIds([worker!, archer!])).toBe(true);
  expect(game.deleteSelectedEntities()).toBe(2);
  for (const ref of refs) expect(game.world.isCurrent(ref)).toBe(true);
  expect(game.getUnitRecallIds('idle-villagers')).toEqual([other]);
  expect(game.getUnitRecallIds('idle-military')).toEqual([]);
  expect(game.countIdleMilitary()).toBe(0);
  expect(game.selectNextIdleMilitary()).toBe(false);
  game.setPaused(false);
  expect(game.step(100).ticks).toBe(1);
  for (const ref of refs) expect(game.world.isCurrent(ref)).toBe(false);
});

it('respects a pending military order without treating formation or stance as work', () => {
  const game = start('auto-aggro-idle-militia-in-vision-fixture');
  const soldier = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'militia')!;
  expect(game.selectUnitsByIds([soldier.id])).toBe(true);
  expect(game.setSelectionStance('no-attack')).toBe(true);
  expect(game.setSelectionFormation('box')).toBe(true);
  expect(game.getUnitRecallIds('idle-military')).toEqual([soldier.id]);
  expect(game.issuePatrolCommand(soldier.x + 6, soldier.y)).toBe(true);
  expect(game.countIdleMilitary()).toBe(0);
  expect(game.getUnitRecallIds('idle-military')).toEqual([]);
  expect(game.selectNextIdleMilitary()).toBe(false);
  expect(game.getUnitRecallIds('military')).toEqual([soldier.id]);
});

it('lets the player take an idle soldier before an automatic attack resolves', () => {
  const game = start('auto-aggro-idle-militia-in-vision-fixture', false);
  const [id] = game.getUnitRecallIds('idle-military');
  expect(stepBridgeUntil(game, () => game.pendingCommands.some(order =>
    order.type === 'unit.attack' && order.data.unitId === id), { maxSteps: 25 })).toBe(true);
  expect(game.getUnitRecallIds('idle-military')).toEqual([id]);
  expect(game.selectNextIdleMilitary()).toBe(true);
  expect(game.getSelectionState().selectedEntityId).toBe(id);
  expect(game.issueMoveCommand(12, 18)).toBe(true);
  expect(game.getUnitRecallIds('idle-military')).toEqual([]);
});

it('releases a worker once the job finishes, and a refused order never reserves them', () => {
  const game = start('queued-orders-fixture', false);
  const ids = workers(game);
  expect(game.selectUnitsByIds([ids[0]!])).toBe(true);
  expect(game.issueContextCommand(12.5, 16)).toBe(false);
  expect(game.getUnitRecallIds('idle-villagers')).toEqual(ids);
  expect(game.issueMoveCommand(12, 16)).toBe(true);
  expect(game.getUnitRecallIds('idle-villagers')).toEqual(ids.slice(1));
  expect(stepBridgeUntil(game, () => game.getUnitRecallIds('idle-villagers').includes(ids[0]!), { maxSteps: 100 })).toBe(true);
  expect(game.world.getComponent(ids[0]!, 'position')).toMatchObject({ x: 12, y: 16 });
});
