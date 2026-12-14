import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

interface Village {
  food?: number;
  wood?: number;
  gold?: number;
  farms?: number;
  houses?: number;
  civilization?: string;
  qualified?: boolean;
}

// One Feudal decision. Nine villagers want three farms. This seat owns
// the first hall and can pay for a farm well before it can afford the next.
function build({ food = 850, gold = 200, wood = 60, farms = 2, houses = 4,
  civilization = 'Britons', qualified = false }: Village = {}): string[] {
  const seed = 'castle-building-budget';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 4, y: 4 }, disableAi: true },
      { owner: 2, townCenter: { x: 34, y: 20 }, startingAge: 'feudal-age',
        startingResources: { food, wood, gold, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 4, 4, { vision: 7 }),
      ownedSpawn('town-center', 2, 34, 20, { vision: 7 }),
      ownedSpawn('barracks', 2, 28, 20, { vision: 5 }),
      ownedSpawn('mill', 2, 29, 16, { vision: 4 }),
      ownedSpawn('blacksmith', 2, 34, 14, { vision: 5 }),
      ...(qualified ? [ownedSpawn('stable', 2, 28, 25, { vision: 5 })] : []),
      ...Array.from({ length: houses }, (_, i) => ownedSpawn('house', 2, 39 + 3 * i, 18, { vision: 3 })),
      ...Array.from({ length: farms }, (_, i) => ownedSpawn('farm', 2, 39 + 2 * i, 22, { vision: 3 })),
      ...Array.from({ length: 9 }, (_, i) => ownedSpawn('villager', 2, 32 + i, 24, { vision: 4 })),
    ],
  };
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', {
    scenario, civilizationsByOwner: new Map([[2, civilization]]),
  }).saveGame();
  const bridge = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const alreadyHere = new Set(bridge.getEconomyState().buildings.map(b => b.id));
  for (let i = 0; i < 5; i++) bridge.step(100);
  return bridge.getEconomyState().buildings
    .filter(b => b.owner === 2 && !alreadyHere.has(b.id))
    .map(b => b.buildingType);
}

describe('saving for the second Castle Age prerequisite', () => {
  it('keeps the wood until the required building is affordable', () => {
    expect(build()).toEqual([]);
    expect(build({ wood: 174 })).toEqual([]);
    expect(build({ wood: 175 })).toEqual(['archery-range']);
  });

  it('still replaces the first two farms and builds a needed House', () => {
    expect(build({ farms: 1 })).toEqual(['farm']);
    expect(build({ houses: 1 })).toEqual(['house']);
  });

  it('allows additional farms until the research and the food buffer are covered', () => {
    expect(build({ gold: 199 })).toEqual(['farm']);
    expect(build({ food: 849 })).toEqual(['farm']);
  });

  it('uses the civilization’s discounted age price', () => {
    expect(build({ civilization: 'Italians', food: 730, gold: 170 })).toEqual([]);
    expect(build({ civilization: 'Italians', food: 729, gold: 170 })).toEqual(['farm']);
  });

  it('releases the reserve for qualified seats, including the Khmer', () => {
    expect(build({ qualified: true })).toEqual(['farm']);
    expect(build({ civilization: 'Khmer' })).toEqual(['farm']);
  });
});
