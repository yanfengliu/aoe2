import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createAiMonkFixture } from '../../src/game/simulation/fixtures/ai/plannerAndMonk';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';

function village(villagers: number, food: number, {
  raid = false, imperial = false, wood = 650, houses = 4,
}: { raid?: boolean; imperial?: boolean; wood?: number; houses?: number } = {}) {
  const seed = 'ai-monk-fixture';
  const scenario = createAiMonkFixture(seed);
  const start = scenario.starts[1]!;
  start.startingAge = imperial ? 'imperial-age' : 'feudal-age';
  start.startingResources = { food, wood, gold: 425, stone: 200 };
  for (let i = 4; i < villagers; i++) scenario.spawns.push(ownedSpawn('villager', 2, 20 + i, 27, { vision: 4 }));
  for (const x of [12, 16, 20, 24].slice(0, houses)) scenario.spawns.push(ownedSpawn('house', 2, x, 7, { vision: 3 }));
  if (raid) scenario.spawns.push(ownedSpawn('knight', 1, 31, 19, { vision: 5 }));
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const world = createWorld(seed, visibility, undefined, 'live', { scenario });
  const game = createSimulationBridge(seed, { savedGame: world.saveGame(), renderProjection: 'on-read' });
  const economy = () => game.getEconomyState();
  expect(economy().ages[2]).toBe(start.startingAge);
  expect(economy().units.filter(u => u.unitType === 'villager' && u.owner === 2)).toHaveLength(villagers);
  const camp = economy().buildings.find(b => b.owner === 2 && b.buildingType === 'lumber-camp')!;
  expect(camp.isComplete).toBe(true);
  game.step(100);
  const orders = game.pendingCommands.map(c => c.data);
  game.step(100);
  const research = (id: number) => economy().buildings.find(b => b.id === id)?.queue.map(q => q.technologyType);
  const town = economy().buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!;
  return { game, orders, upgrades: () => research(camp.id), town: research(town.id) };
}

describe('the computer invests in its woodcutters', () => {
  it('buys Double-Bit Axe once from spare food and wood without delaying a funded age', () => {
    const { game, upgrades, town } = village(10, 1200);
    expect(upgrades()).toEqual(['double-bit-axe']);
    expect(town).toContain('castle-age');
    for (let t = 0; t < 120; t++) game.step(100);
    expect(upgrades()).toEqual(['double-bit-axe']);
  });

  it('defers the upgrade while the village is small or under attack', () => {
    expect(village(9, 1200).upgrades()).toEqual([]);
    expect(village(10, 1200, { raid: true }).upgrades()).toEqual([]);
  });

  it('leaves room for the next Villager in Imperial Age', () => {
    const short = village(12, 149, { imperial: true });
    expect(short.upgrades()).toEqual([]);
    expect(short.orders).toContainEqual(expect.objectContaining({ unitType: 'villager' }));
    expect(village(12, 150, { imperial: true }).upgrades()).toEqual(['double-bit-axe']);
  });

  it('leaves the wood for a House already requested in the same decision', () => {
    const short = village(10, 1200, { imperial: true, houses: 1, wood: 60 });
    expect(short.orders).toContainEqual(expect.objectContaining({ buildingType: 'house' }));
    expect(short.orders).not.toContainEqual(expect.objectContaining({ technologyType: 'double-bit-axe' }));
    expect(short.upgrades()).toEqual([]);
  });

  it('protects the age-up when still saving or just able to pay for it', () => {
    expect(village(12, 600).upgrades()).toEqual([]);
    const exact = village(12, 800);
    expect(exact.town).toContain('castle-age');
    expect(exact.upgrades()).toEqual([]);
  });
});
