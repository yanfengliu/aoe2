import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

function job({ visible = true, safe = true, danger = 'scout' as 'scout' | 'villager', tree = false } = {}) {
  const town = { x: 20, y: 14 };
  const seed = 'stationary-rider';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 46, y: 24 }, disableAi: true },
      { owner: 2, townCenter: town, startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 46, 24, { vision: 8 }),
      ownedSpawn('town-center', 2, town.x, town.y, { vision: 3 }),
      ownedSpawn(danger, 1, 10, 14, { vision: 5 }),
      ownedSpawn('villager', 2, 19, 14, { vision: visible ? 11 : 4 }),
      gaiaSpawn('berry-bush', 12, 14, { amount: 125 }),
      ...(safe ? [gaiaSpawn(tree ? 'tree' : 'berry-bush', 20, 27, { amount: 100 })] : []),
    ],
  };
  const start = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', { scenario });
  const game = createSimulationBridge(seed, { savedGame: start.saveGame(), renderProjection: 'on-read' });
  const e = game.getEconomyState();
  const id = e.units.find(u => u.owner === 2 && u.unitType === 'villager')!.id;
  expect(game.isCellVisibleForOwner(2, 10, 14)).toBe(visible);
  game.step(100);
  const gatherer = game.world.getComponent<GathererComponent>(id, 'gatherer')!;
  const site = e.resources.find(r => r.id === gatherer.targetResourceId);
  return { game, site };
}

describe('a rider guarding the nearest food', () => {
  it('sends the automatic worker to the farther unguarded berries, where food can be delivered', () => {
    const { game, site } = job();
    expect(site).toMatchObject({ x: 20, y: 27 });
    for (let i = 0; i < 900; i++) game.step(100);
    const e = game.getEconomyState();
    expect(e.resources.find(r => r.id === site!.id)!.amount).toBeLessThanOrEqual(90);
    expect(e.resources.find(r => r.x === 12 && r.y === 14)!.amount).toBe(125);
  });

  it('takes a safer job of a different kind before resorting to the guarded node', () => {
    expect(job({ tree: true }).site).toMatchObject({ x: 20, y: 27 });
    expect(job({ safe: false }).site).toMatchObject({ x: 12, y: 14 });
  });

  it('reconsiders the nearer berries when the rider leaves, including after a reload', () => {
    const { game } = job();
    const rider = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'scout')!;
    expect(game.selectEntityById(rider.id)).toBe(true);
    expect(game.deleteSelectedEntity()).toBe(true);
    const savedGame = game.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (const b of [game, resumed]) {
      for (let i = 0; i < 2200; i++) b.step(100);
      const berries = b.getEconomyState().resources.find(r => r.x === 12 && r.y === 14);
      expect(berries?.amount ?? 0).toBeLessThan(125);
    }
  });

  it('does not predict a rider in fog or avoid a passing civilian', () => {
    expect(job({ visible: false }).site).toMatchObject({ x: 12, y: 14 });
    expect(job({ danger: 'villager' }).site).toMatchObject({ x: 12, y: 14 });
  });
});
