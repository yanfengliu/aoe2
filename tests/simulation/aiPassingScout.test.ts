import { describe, expect, it } from 'vitest';
import { garrisonedByBuildingCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { codecSlotValue } from './saveBlobTestUtils';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { findBaseSighting } from '../../src/game/simulation/bridge/systems/aiSystem';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

const town = { x: 20, y: 14 };
const rider = { x: 25, y: 11 };

function visit({ x = rider.x, y = rider.y, worker = 13, workerX = 24, companion = false, lone = 'scout' as 'scout' | 'militia' } = {}) {
  const seed = 'passing-rider';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 46, y: 24 }, disableAi: true },
      { owner: 2, townCenter: town, startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 46, 24, { vision: 8 }),
      ownedSpawn('town-center', 2, town.x, town.y, { vision: 9 }),
      ownedSpawn(lone, 1, x, y, { vision: 6 }),
      ...(companion ? [ownedSpawn('scout', 1, 24, 10, { vision: 6 })] : []),
      ownedSpawn('villager', 2, workerX, worker, { vision: 4 }),
      ownedSpawn('villager', 2, 18, 14, { vision: 4 }),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const start = createWorld(seed, map, undefined, 'live', { scenario });
  const game = createSimulationBridge(seed, { savedGame: start.saveGame(), renderProjection: 'on-read' });
  const id = game.getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!.id;
  const see = (legacy = false, all = true) => findBaseSighting(game.world, {
    isVisible: (_owner, xx, yy) => all || (xx === x && yy === y),
  }, 2, id, town, new Map(), legacy);
  function orders() {
    expect(game.isCellVisibleForOwner(2, x, y)).toBe(true);
    game.step(100);
    return game.pendingCommands.filter(c => (c.data as { garrison?: boolean }).garrison);
  }
  return { see, orders, game, id };
}

describe('a passing scout at the edge of town', () => {
  it('keeps workers gathering when a lone scout passes at a distance', () => {
    const { orders, see } = visit();
    expect(see(true)).toEqual(rider);
    expect(orders()).toHaveLength(0);
  });

  it('still calls the whole village in for a close rider, a threatened worker or a soldier', () => {
    expect(visit({ x: 19, y: 14 }).orders()).toHaveLength(2);
    expect(visit({ worker: 12 }).orders()).toHaveLength(2);
    expect(visit({ lone: 'militia' }).orders()).toHaveLength(2);
  });

  it.each([
    [16, 17], [27, 26],
  ])('calls both workers when a soldier closes from either side at x=%i', (x, workerX) => {
    const { orders } = visit({ x, y: 16, worker: 16, workerX, lone: 'militia' });
    expect(orders()).toHaveLength(2);
  });

  it.each([15, 28])('measures the worker’s walk from the nearest Town Center edge at x=%i', workerX => {
    const { orders } = visit({ x: 25, y: 17, workerX, worker: 17, lone: 'militia' });
    expect(orders()).toHaveLength(2);
  });

  it.each([[16, 17], [27, 26]])('shelters both workers before the soldier at x=%i can kill one', (x, workerX) => {
    const { game, id } = visit({ x, y: 16, worker: 16, workerX, lone: 'militia' });
    const workers = game.getEconomyState().units.filter(u => u.owner === 2).map(u => u.id);
    expect(workers).toHaveLength(2);
    for (let tick = 0; tick < 120; tick++) game.step(100);
    const inside = new Map(codecSlotValue(game.saveGame(), garrisonedByBuildingCodec)).get(id);
    expect.soft(inside?.slice().sort()).toEqual(workers.sort());
    expect(game.getEconomyState().units.some(u => u.unitType === 'militia')).toBe(false);
  });

  it('counts a second attacker only in sight and keeps the first id in a tie', () => {
    const { see, orders } = visit({ companion: true });
    expect(see()).toEqual(rider);
    expect(see(false, false)).toBeNull();
    expect(orders()).toHaveLength(2);
  });
});
