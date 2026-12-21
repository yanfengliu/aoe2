// A production order copies its route into the recruit. Later edits to the
// flag affect the next recruit, not a unit that has already left.
import type { Position } from 'civ-engine';
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent, ResourceComponent } from '../../src/game/simulation/types';

const seed = 'rally-gather-eligibility-fixture';
const options = { renderProjection: 'on-read' } as const;
type Game = ReturnType<typeof createSimulationBridge>;
function town(game: Game) {
  const site = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
  expect(game.selectEntityById(site.id)).toBe(true);
  return site;
}
function ticks(game: Game, n: number) {
  for (let i = 0; i < n; i++) game.step(100);
}
function reload(game: Game) {
  return createSimulationBridge(seed, { ...options, savedGame: game.saveGame() });
}

it('shows each accepted leg while paused and preserves the whole route in a save', () => {
  const game = createSimulationBridge(seed, options);
  const own = town(game);
  game.setPaused(true);
  expect(game.issueContextCommand(3, 10)).toBe(true);
  expect(game.issueContextCommand(7, 14, false, true)).toBe(true);
  const tree = game.getEconomyState().resources.find(r => r.x === 12 && r.y === 12)!;
  expect(game.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
  const route = { via: [{ x: 3, y: 10 }, { x: 7, y: 14 }], x: 12, y: 12, resourceType: 'tree' };
  expect(game.getSelectionState().rallyPoint).toEqual(route);
  const copy = reload(game);
  copy.setPaused(false);
  ticks(copy, 1);
  expect(town(copy).id).toBe(own.id);
  expect(copy.getSelectionState().rallyPoint).toEqual(route);
  expect(copy.issueContextCommand(3, 10)).toBe(true);
  expect(copy.getSelectionState().rallyPoint).toEqual({ x: 3, y: 10 });
  expect(copy.issueAction('remove-gather-point')).toBe(true);
  expect(copy.issueContextCommand(10, 9, false, true)).toBe(true);
  expect(copy.getSelectionState().rallyPoint).toEqual({ x: 10, y: 9 });
});

it.each([false, true])('walks both ground legs before gathering and keeps the order on load (released %s)', released => {
  let game = createSimulationBridge(seed, options);
  const own = town(game);
  const tree = game.getEconomyState().resources.find(r => r.resourceType === 'tree')!;
  if (released) {
    expect(game.issueContextCommandAtEntity(own.id)).toBe(true);
    expect(game.queueTrainUnit('villager')).toBe(true);
    ticks(game, 250);
    expect(game.getSelectionState().inventory).toMatch(/^1 \/ /);
  }
  expect(game.issueContextCommand(2, 8)).toBe(true);
  expect(game.issueContextCommand(3, 15, false, true)).toBe(true);
  expect(game.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
  if (released) expect(game.issueAction('ungarrison')).toBe(true);
  else expect(game.queueTrainUnit('villager')).toBe(true);
  ticks(game, released ? 1 : 250);
  const unit = game.getEconomyState().units.find(u => u.owner === 1)!;
  // The first point is on the west side. Spawning at the tree side would
  // force the worker to walk back around the building.
  expect(unit.x).toBeLessThan(4);
  expect(game.issueContextCommand(12, 3)).toBe(true);
  const visited: string[] = [];
  for (let i = 0; i < 660; i++) {
    if (i === 12 || i === 98) game = reload(game);
    const job = game.world.getComponent<GathererComponent>(unit.id, 'gatherer')!;
    const at = game.world.getComponent<Position>(unit.id, 'position')!;
    const key = [at.x, at.y].join(',');
    if ((key === '2,8' || key === '3,15') && !visited.includes(key)) visited.push(key);
    if (job.targetResourceId === tree.id) expect(visited).toEqual(['2,8', '3,15']);
    if (job.carriedAmount > 0) {
      expect(job.targetResourceId).toBe(tree.id);
      expect(job.carriedResource).toBe('wood');
      return;
    }
    game.step(100);
  }
  throw Error('the route did not end at the tree');
});

it('keeps one route per building, limits it to eight queued legs and replaces it on self', () => {
  const game = createSimulationBridge(seed, options);
  const own = town(game);
  for (let x = 9; x <= 20; x++) expect(game.issueContextCommand(x, 3, false, true)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toEqual({
    x: 17, y: 3, via: Array.from({ length: 8 }, (_, i) => ({ x: 9 + i, y: 3 })),
  });
  ticks(game, 2);
  expect(game.getSelectionState().rallyPoint?.via).toHaveLength(8);
  expect(game.issueContextCommandAtEntity(own.id, { queue: true })).toBe(true);
  expect(game.getSelectionState().rallyPoint).toEqual({ x: own.x, y: own.y, inside: true });
  expect(game.issueContextCommand(3, 10, false, true)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toEqual({ x: 3, y: 10 });
});

it('completes a harvest, walks the next leg and works the final Farm', () => {
  const game = createSimulationBridge(seed, options);
  const tree = game.getEconomyState().resources.find(r => r.resourceType === 'tree')!;
  game.world.runMaintenance(() => {
    const node = game.world.getComponent<ResourceComponent>(tree.id, 'resource')!;
    game.world.setComponent(tree.id, 'resource', { ...node, amount: 1 });
  });
  town(game);
  expect(game.issueContextCommandAtEntity(tree.id)).toBe(true);
  expect(game.issueContextCommand(16, 10, false, true)).toBe(true);
  expect(game.issueContextCommand(12, 6, false, true)).toBe(true);
  expect(game.queueTrainUnit('villager')).toBe(true);
  ticks(game, 250);
  const worker = game.getEconomyState().units.find(u => u.owner === 1)!;
  const wood = game.getEconomyState().playerResources[1]!.wood;
  let walked = false;
  for (let i = 0; i < 1250; i++) {
    game.step(100);
    const at = game.world.getComponent<Position>(worker.id, 'position')!;
    if (at.x === 16 && at.y === 10) walked = true;
    const job = game.world.getComponent<GathererComponent>(worker.id, 'gatherer')!;
    if (job.carriedResource === 'food' && job.carriedAmount > 0) {
      expect(walked).toBe(true);
      expect(game.world.getComponent<Position>(job.targetResourceId!, 'position')).toEqual({ x: 12, y: 6 });
      expect(game.getEconomyState().playerResources[1]!.wood).toBe(wood + 1);
      return;
    }
  }
  throw Error('the queued route never reached the Farm');
});

it('a direct order to a recruit clears its remaining work and ground stops', () => {
  const game = createSimulationBridge(seed, options);
  town(game);
  game.issueContextCommand(3, 15);
  game.issueContextCommand(12, 12, false, true);
  game.issueContextCommand(15, 9, false, true);
  expect(game.queueTrainUnit('villager')).toBe(true);
  ticks(game, 250);
  const worker = game.getEconomyState().units.find(u => u.owner === 1)!;
  game.selectEntityById(worker.id);
  expect(game.issueMoveCommand(4, 11)).toBe(true);
  ticks(game, 550);
  expect(game.world.getComponent<Position>(worker.id, 'position')).toEqual({ x: 4, y: 11 });
  expect(game.getEconomyState().resources.find(r => r.resourceType === 'tree')!.amount).toBe(100);
});

it.each([
  ['building-card-keys-fixture', 'barracks', 'militia', 210, [[1, 12], [1, 15], [5, 15]]],
  ['naval-fixture', 'dock', 'fishing-ship', 400, [[15, 12], [18, 13], [17, 10]]],
] as const)('takes every leg from the %s producer', (map, producer, type, start, stops) => {
  const game = createSimulationBridge(map, options);
  const site = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === producer)!;
  game.selectEntityById(site.id);
  for (const [i, [x, y]] of stops.entries()) expect(game.issueContextCommand(x, y, false, i > 0)).toBe(true);
  expect(game.queueTrainUnit(type)).toBe(true);
  ticks(game, start);
  const worker = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === type)!;
  const left: (readonly number[])[] = [...stops];
  if (type === 'fishing-ship') left.pop();
  for (let t = 0; t < 300; t++) {
    const { x, y } = game.world.getComponent<Position>(worker.id, 'position')!;
    if (x === left[0]?.[0] && y === left[0]?.[1]) left.shift();
    game.step(100);
  }
  expect(left).toEqual([]);
  if (type === 'fishing-ship') {
    const fish = game.getEconomyState().resources.find(r => r.x === 17 && r.y === 10)!;
    expect(fish.amount).toBeLessThan(200);
  } else {
    expect(game.world.getComponent<Position>(worker.id, 'position')).toEqual({ x: 5, y: 15 });
  }
});

it.each([250, 535])('appends a worker waypoint behind the intact route at tick %i', start => {
  const game = createSimulationBridge(seed, options);
  town(game);
  const tree = game.getEconomyState().resources.find(r => r.resourceType === 'tree')!;
  game.world.runMaintenance(() => {
    const node = game.world.getComponent<ResourceComponent>(tree.id, 'resource')!;
    game.world.setComponent(tree.id, 'resource', { ...node, amount: 3 });
  });
  game.issueContextCommand(2, 8);
  game.issueContextCommand(12, 12, false, true);
  expect(game.queueTrainUnit('villager')).toBe(true);
  ticks(game, start);
  const worker = game.getEconomyState().units.find(u => u.owner === 1)!;
  game.selectEntityById(worker.id);
  const initial = game.getEconomyState().playerResources[1]!.wood;
  expect(game.issueMoveCommand(2, 14, { queue: true })).toBe(true);
  let finished = false;
  for (let i = 0; i < 1400; i++) {
    game.step(100);
    const at = game.world.getComponent<Position>(worker.id, 'position')!;
    if (at.x === 2 && at.y === 14) {
      expect(game.getEconomyState().playerResources[1]!.wood).toBe(initial + 3);
      finished = true;
      break;
    }
  }
  expect(finished).toBe(true);
});
