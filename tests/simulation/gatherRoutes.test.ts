import type { Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { playerResourcesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { distanceFromBuildingFootprint } from '../../src/game/simulation/bridge/pureHelpers';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { ENEMY_DEFENCE_SAFE_BUSH } from '../../src/game/simulation/fixtures/enemyDefences';
import type { GathererComponent, PlayerResources, ResourceComponent } from '../../src/game/simulation/types';
import { stateSlot } from './saveBlobTestUtils';

// An open plain. The only food left is a safe bush on the far side of the
// other town. The ordinary shortest walk crosses that town on BOTH legs.
function trip(mode: 'automatic' | 'carrier' | 'ally' | 'explicit') {
  const setup = createSimulationBridge('enemy-defence-gather-fixture', {
    teamsByOwner: new Map([[1, 1], [2, mode === 'ally' ? 1 : 2]]),
  });
  const { units, resources } = setup.getEconomyState();
  const worker = units.find((u) => u.owner === 2 && u.unitType === 'villager')!.id;
  const bush = resources.find((r) => r.x === ENEMY_DEFENCE_SAFE_BUSH.x)!.id;
  const spent = resources.find((r) => r.id !== bush)!.id;
  setup.world.runMaintenance(() => {
    setup.world.setComponent(bush, 'position', { x: 0, y: 9 });
    const food = setup.world.getComponent<ResourceComponent>(spent, 'resource')!;
    setup.world.setComponent(spent, 'resource', { ...food, amount: 0 });
    if (mode === 'ally') {
      // Maintain a second living side or the match ends at the first tick.
      const house = setup.world.createEntity();
      setup.world.addComponent(house, 'building', { buildingType: 'house', owner: 3 });
      setup.world.addComponent(house, 'position', { x: 52, y: 26 });
    }
    if (mode === 'carrier') {
      const g = setup.world.getComponent<GathererComponent>(worker, 'gatherer')!;
      setup.world.setComponent(worker, 'position', { x: 0, y: 8 });
      setup.world.setComponent(worker, 'unitTransform', { fineX: 0, fineY: 32 });
      setup.world.setComponent(worker, 'gatherer', {
        ...g, task: 'to-dropoff', carriedAmount: 10, carriedResource: 'food',
      });
    }
    if (mode === 'explicit') {
      const g = setup.world.getComponent<GathererComponent>(worker, 'gatherer')!;
      setup.world.setComponent(worker, 'gatherer', {
        ...g, task: 'to-resource', desiredResource: 'food', targetResourceId: bush, hasExplicitGatherOrder: true,
      });
    }
  });
  // Loading rebuilds the same occupancy and pathfinding state a real match uses.
  const savedGame = structuredClone(setup.saveGame());
  if (mode === 'ally') {
    const stocks = stateSlot<Array<[number, PlayerResources]>>(savedGame, playerResourcesCodec.slot);
    stocks.push([3, { food: 0, wood: 0, stone: 0, gold: 0 }]);
  }
  const game = createSimulationBridge(undefined, { savedGame });
  const stock = () => game.getEconomyState().playerResources[2]!.food;
  const initial = stock();
  let outward = Infinity;
  let returning = Infinity;
  let carrying = false;
  for (let tick = 0; tick < 1_500; tick++) {
    game.step(100);
    const pos = game.world.getComponent<Position>(worker, 'position');
    const g = game.world.getComponent<GathererComponent>(worker, 'gatherer');
    if (!pos || !g) break;
    const gap = distanceFromBuildingFootprint({ x: 8, y: 8 }, { width: 4, height: 4 }, pos);
    if (g.carriedAmount > 0) {
      carrying = true;
      returning = Math.min(returning, gap);
    } else if (carrying) break;
    else outward = Math.min(outward, gap);
  }
  return { outward, returning, delivered: stock() - initial };
}

describe('automatic gather trips around enemy towns', () => {
  it('keeps clear of the six-cell reach on the way out AND returns a real load safely', () => {
    const journey = trip('automatic');
    expect.soft(journey.outward).toBeGreaterThan(6);
    expect.soft(journey.returning).toBeGreaterThan(6);
    expect(journey.delivered).toBeGreaterThan(0);
  });

  it('routes a returning carrier in a loaded game, even without an outbound plan', () => {
    const journey = trip('carrier');
    expect.soft(journey.returning).toBeGreaterThan(6);
    expect(journey.delivered).toBe(10);
  });

  it('does not detour around an ally', () => {
    const journey = trip('ally');
    expect(journey.outward).toBeLessThanOrEqual(6);
    expect(journey.returning).toBeLessThanOrEqual(6);
    expect(journey.delivered).toBeGreaterThan(0);
  });

  it('keeps the direct approach on an explicit order', () => {
    expect(trip('explicit').outward).toBeLessThanOrEqual(6);
  });
});
