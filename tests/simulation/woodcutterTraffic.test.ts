import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { TRAFFIC_CONTEST_FIRST_TREE, TRAFFIC_CONTEST_WALL_X } from '../../src/game/simulation/fixtures/trafficContest';

const seed = 'traffic-contest-fixture';
const wall = TRAFFIC_CONTEST_WALL_X;

function sendWoodcutters() {
  const game = createSimulationBridge(seed, {
    disableAiForOwners: new Set([2]), renderProjection: 'on-read',
  });
  const workers = game.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager' && u.x < wall);
  expect(workers.length).toBe(24);
  expect(game.selectUnitsByIds(workers.map(u => u.id))).toBe(true);
  expect(game.issueContextCommand(TRAFFIC_CONTEST_FIRST_TREE.x, TRAFFIC_CONTEST_FIRST_TREE.y)).toBe(true);
  return { game, workers };
}

// Two streams of villagers share a single opening. Only the worker with
// the turn can cross it. The queue may close up within its existing cells.
it('brings every woodcutter back through a busy gap without simultaneous entries', () => {
  const { game, workers } = sendWoodcutters();
  const start = game.getHudState().playerResources.wood;
  const previous = new Map(workers.map(u => [u.id, u.x]));
  const returned = new Set<number>();
  let entries = 0, late = 0, attempts = 0;
  for (let tick = 1; tick <= 4000; tick++) {
    game.step(100);
    let entering = 0;
    for (const { id } of workers) {
      const p = game.world.getComponent(id, 'position')!;
      const t = game.world.getComponent(id, 'unitTransform')!;
      const last = previous.get(id)!;
      previous.set(id, p.x);
      if (last !== wall && p.x === wall) {
        entering++;
        if (last > wall && tick <= 3000) returned.add(id);
      }
      if (t.trafficAttemptTick !== tick - 1 || t.trafficProgressCellX !== p.x || t.trafficProgressCellY !== p.y) continue;
      attempts++;
      if (tick - 1 - t.trafficProgressTick! >= 300) late++;
    }
    entries = Math.max(entries, entering);
  }
  // Formerly only 17 had returned by tick 3000. More than a quarter
  // of all walking ticks belonged to queues already 30 seconds old.
  expect(entries).toBe(1);
  expect(returned.size).toBe(workers.length);
  expect(late).toBeLessThan(attempts / 4);
  expect(game.getHudState().playerResources.wood - start).toBeGreaterThanOrEqual(500);
}, 60_000);

it('resumes the same trips, waiting times and deliveries when saved in a queue', () => {
  const { game, workers } = sendWoodcutters();
  for (let i = 0; i < 1000; i++) game.step(100);
  const waiting = workers.some(({ id }) => {
    const t = game.world.getComponent(id, 'unitTransform')!;
    return t.trafficAttemptTick === 999 && t.trafficProgressTick! < 899;
  });
  expect(waiting).toBe(true);
  const loaded = createSimulationBridge(seed, {
    savedGame: game.saveGame(), disableAiForOwners: new Set([2]), renderProjection: 'on-read',
  });
  const trips = (g: typeof game) => workers.map(({ id }) => {
    const t = g.world.getComponent(id, 'unitTransform')!;
    return [t.fineX, t.fineY, t.moveCarryHundredths, t.trafficProgressTick, t.trafficIntentKey];
  });
  for (let i = 0; i < 240; i++) {
    game.step(100);
    loaded.step(100);
    expect(trips(loaded)).toEqual(trips(game));
  }
  expect(loaded.getHudState().playerResources.wood).toBe(game.getHudState().playerResources.wood);
}, 60_000);
