import { expect, it } from 'vitest';

import { TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import type { GathererComponent, UnitTransformComponent } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

const seed = 'naval-fixture';

function longWalk(boat: boolean, anotherMine = false, queued?: 'move' | 'mine') {
  const base = createNavalFixture(seed);
  const terrain = createGrassFixtureTerrain();
  if (anotherMine) {
    // Both mines are beyond the same one-tile passage.
    for (const y of [15, 17]) setTerrainKind(terrain, 51, y, 'water');
  }
  if (boat) {
    // Route the faster ship around a peninsula.
    for (let x = 2; x <= 58; x++) {
      setTerrainKind(terrain, x, x > 12 && x < 24 ? 29 : 16, 'water');
    }
    for (let y = 17; y <= 29; y++) {
      setTerrainKind(terrain, 12, y, 'water');
      setTerrainKind(terrain, 24, y, 'water');
    }
  }
  const visibility = new LayeredVisibilityMap(base.width, base.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...base, terrain,
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 10 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 5 }),
      ownedSpawn('militia', 1, 57, 20, { vision: 6 }),
      ownedSpawn(boat ? 'fishing-ship' : 'villager', 1, 3, 16, { vision: 6 }),
      ...(boat ? [ownedSpawn('dock', 1, 2, 13, { vision: 5 })] : []),
      gaiaSpawn(boat ? 'fish' : 'gold-mine', 57, 16, { amount: 100 }),
      ...(anotherMine ? [gaiaSpawn('gold-mine', 58, 16, { amount: 100 })] : []),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, resources } = game.getEconomyState();
  const worker = units.find(u => u.x === 3)!.id;
  const target = resources.find(r => r.x === 57)!.id;
  game.selectEntityById(worker);
  expect(game.issueContextCommand(57, 16)).toBe(true);
  if (queued === 'mine') {
    const next = resources.find(r => r.x === 58)!.id;
    expect(game.issueContextCommandAtEntity(next, { queue: true })).toBe(true);
  }
  if (queued === 'move') {
    expect(game.issueMoveCommand(47, 16, { queue: true })).toBe(true);
    expect(game.issueMoveCommand(47, 18, { queue: true })).toBe(true);
  }
  for (let i = 0; i < 599; i++) game.step(100);
  return { game, worker, target };
}

it.each(['villager', 'fishing-ship'])('keeps a %s headed to its chosen resource past a minute of travel', kind => {
  const { game, worker, target } = longWalk(kind === 'fishing-ship');
  const read = (b = game) => b.world.getComponent<GathererComponent>(worker, 'gatherer')!;
  expect(read()).toMatchObject({ task: 'to-resource', targetResourceId: target });
  const resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (const b of [game, resumed]) {
    b.step(100);
    expect(read(b)).toMatchObject({ task: 'to-resource', targetResourceId: target });
    for (let t = 600; t < 735; t++) b.step(100);
    expect(read(b)).toMatchObject({ task: 'gathering', targetResourceId: target });
    expect(read(b).carriedAmount).toBeGreaterThan(0);
  }
});

it('replays a long order and keeps the old time limit in historical recordings', () => {
  const { game, worker, target } = longWalk(false);
  const saved = game.saveGame();
  const live = createReplayWorldOnly(saved.worldSnapshot);
  live.step();
  expect(live.getComponent<GathererComponent>(worker, 'gatherer')?.targetResourceId).toBe(target);
  delete worldStateOf(saved)[TIER_3_SLOTS.pendingHumanCommands];
  const old = createReplayWorldOnly(saved.worldSnapshot);
  old.step();
  expect(old.getComponent<GathererComponent>(worker, 'gatherer')?.task).toBe('idle');
});

it.each(['alone', 'another mine', 'queued move', 'queued mine'])('resolves a full minute stuck in one cell (%s)', scenario => {
  const queue = scenario === 'queued mine' ? 'mine' : scenario === 'queued move' ? 'move' : undefined;
  const { game, worker } = longWalk(false, scenario !== 'alone', queue);
  const { world } = game;
  world.runMaintenance(() => {
    const transform = world.getComponent<UnitTransformComponent>(worker, 'unitTransform')!;
    world.setComponent(worker, 'unitTransform', {
      ...transform,
      trafficProgressCellX: 51, trafficProgressCellY: 16,
      trafficProgressTick: 0, trafficAttemptTick: 598,
    });
  });
  const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  b.step(100);
  const order = b.world.getComponent<GathererComponent>(worker, 'gatherer')!;
  if (scenario === 'queued move') {
    expect(b.getDebugSnapshot().unitPaths.find(p => p.id === worker)).toMatchObject({
      commandType: 'move', toX: 47, toY: 16,
    });
    for (let t = 0; t < 115; t++) b.step(100);
    expect(b.world.getComponent(worker, 'position')).toEqual({ x: 47, y: 18 });
    expect(b.world.getComponent(worker, 'gatherer')).toMatchObject({ task: 'idle', targetResourceId: null });
    return;
  }
  if (scenario === 'alone') {
    expect(order).toMatchObject({ task: 'idle', targetResourceId: null });
    return;
  }
  const next = b.getEconomyState().resources.find(r => r.x === 58)!.id;
  expect(order).toMatchObject({ task: 'to-resource', targetResourceId: next });
  if (scenario === 'queued mine') expect(order.hasExplicitGatherOrder).toBe(true);
  expect(b.world.getComponent(worker, 'unitTransform')).toMatchObject({
    trafficProgressTick: 0, trafficAttemptTick: 599, trafficDirectionX: 1, trafficDirectionY: 0,
  });
  b.step(100);
  expect(b.world.getComponent(worker, 'unitTransform')).toMatchObject({
    trafficProgressTick: 0, trafficAttemptTick: 600,
  });
});
