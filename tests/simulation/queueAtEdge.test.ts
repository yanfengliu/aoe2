import { expect, it } from 'vitest';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNarrowCorridorFixture } from '../../src/game/simulation/fixtures/economyBasics/fogAndMovement';

const seed = 'narrow-corridor-fixture';

// A worker waiting at the west edge of its own tile may still be off
// the lane centre. The leader needs ten ticks to cross the next line.
function queue(y: number) {
  const scenario = createNarrowCorridorFixture(seed);
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scenario,
    spawns: [...scenario.spawns, ownedSpawn('villager', 1, 15, 8, {}), ownedSpawn('villager', 1, 16, 8, {})],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const worker = (x: number) => game.getEconomyState().units.find(u => u.owner === 1 && u.x === x)!.id;
  const front = worker(15);
  const rear = worker(16);
  game.world.setComponent(front, 'unitTransform', { fineX: 62, fineY: 34 });
  game.world.setComponent(rear, 'unitTransform', { fineX: 64, fineY: y });
  game.selectEntityById(front);
  expect(game.issueMoveCommand(12, 8)).toBe(true);
  game.selectEntityById(rear);
  expect(game.issueMoveCommand(13, 8)).toBe(true);
  return { game, front, rear };
}

it.each([33, 34, 35])('uses time waiting at the tile edge to be ready on the first open tick from fine y %i', y => {
  const { game, front, rear } = queue(y);
  for (let t = 0; t < 4; t++) game.step(100);
  const resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (const b of [game, resumed]) {
    const at = (id: number) => b.world.getComponent(id, 'unitTransform')!;
    for (let t = 4; t < 10; t++) {
      b.step(100);
      expect(at(rear).fineX).toBe(64);
    }
    expect(at(front).fineX).toBe(59);
    expect(at(rear).fineY).toBe(34);
    expect(at(rear).trafficProgressTick).toBe(0);
    b.step(100);
    expect(at(rear).fineX).toBe(63);
    expect(at(rear).fineY).toBe(34);
  }
});
