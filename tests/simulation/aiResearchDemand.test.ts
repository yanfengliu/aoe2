import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { productionQueuesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createAiSiegeRamFixture } from '../../src/game/simulation/fixtures/aiEscrow';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import type { ResearchableTechnologyType } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

// In the 45,000-tick match an Imperial seat at 200/200 spent 800 food
// and 750 wood on Heavy Scorpions. Neither a Scorpion nor a queue for
// one appeared all match. Isolate that last offer at an idle Workshop.
function decision({
  beneficiary = 'none', food = 800, house = false, planned = false,
}: { beneficiary?: 'none' | 'own' | 'enemy' | 'queued'; food?: number; house?: boolean; planned?: boolean } = {}) {
  const seed = 'ai-siege-ram-fixture';
  const researched: ResearchableTechnologyType[] = [
    'onager-upgrade', 'capped-ram-upgrade', 'siege-ram-upgrade',
  ];
  if (!planned) researched.push('siege-onager-upgrade');
  const scenario = createAiSiegeRamFixture(seed, 0, 1000, { researched });
  scenario.spawns = scenario.spawns.filter(s => s.kind !== 'archery-range' && s.kind !== 'barracks');
  scenario.spawns.push(ownedSpawn('market', 2, 46, 22, { vision: 5 }));
  if (house) scenario.spawns = scenario.spawns.filter(s => s.kind !== 'house');
  if (house) for (const y of [28, 29]) scenario.spawns.push(ownedSpawn('villager', 2, 38, y, { vision: 4 }));
  if (beneficiary === 'own' || beneficiary === 'enemy') {
    scenario.spawns.push(ownedSpawn('scorpion', beneficiary === 'own' ? 2 : 1, 36, 29, { vision: 4 }));
  }
  // The fixture's usual owner cannot research Siege Onager.
  if (planned) scenario.starts[1]!.civilization = 'Celts';
  scenario.starts[1]!.startingResources = { food, gold: 1500, wood: 1800, stone: 700 };
  const populationCap = house ? 100 : beneficiary === 'own' ? 4 : 3;
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const world = createWorld(seed, visibility, undefined, 'live', { scenario, populationCap });
  const savedGame = world.saveGame();
  const workshop = world.getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === 'siege-workshop')!;
  if (beneficiary === 'queued') {
    worldStateOf(savedGame)[productionQueuesCodec.slot] = [[workshop.id, [{
      kind: 'unit', label: 'Scorpion', unitType: 'scorpion', totalTicks: 300, remainingTicks: 200, isBlocked: false,
    }]]];
  }
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const initial = game.getEconomyState();
  if (beneficiary === 'queued') {
    const entries = initial.buildings.find(b => b.id === workshop.id)!.queue;
    expect(entries.map(q => q.unitType)).toEqual(['scorpion']);
  }
  const full = house ? 5 : populationCap;
  expect(initial.population[2]).toMatchObject({ current: full, cap: full });
  expect(initial.ages[2]).toBe('imperial-age');
  game.step(100);
  const trades = game.pendingCommands.filter(c => c.type === 'market.action').map(c => c.data);
  game.step(100);
  const queue = game.getEconomyState().buildings.find(b => b.id === workshop.id)!.queue;
  const research = queue.filter(q => q.kind === 'technology').map(q => q.technologyType);
  return { research, trades, queue };
}

describe('research decisions at the Imperial population limit', () => {
  it('skips upgrades of an unused line even when the opponent fields it', () => {
    expect(decision().research).toEqual([]);
    expect(decision({ beneficiary: 'enemy' }).research).toEqual([]);
  });

  it('does not buy food to save toward a skipped upgrade', () => {
    expect(decision({ food: 750 }).trades).toEqual([]);
    expect(decision({ food: 750, beneficiary: 'own' }).trades).toMatchObject([{ actionType: 'buy-food' }]);
  });

  it('retains the upgrade for existing and queued units', () => {
    const upgrade = ['heavy-scorpion-upgrade'];
    expect(decision({ beneficiary: 'own' }).research).toEqual(upgrade);
    const order = decision({ beneficiary: 'queued' });
    expect(order.queue[0]?.unitType).toBe('scorpion');
    expect(order.research).toEqual(upgrade);
  });

  it('retains planned lines and makes no exception for a temporary shortage of Houses', () => {
    expect(decision({ planned: true, food: 1600 }).research).toEqual(['siege-onager-upgrade']);
    expect(decision({ house: true }).research).toEqual(['heavy-scorpion-upgrade']);
  });
});
