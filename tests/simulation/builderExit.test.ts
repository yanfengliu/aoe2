import { expect, it } from 'vitest';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

const seed = 'builders-in-a-pocket';

// The tile at (12, 12) has one exit, north through the proposed site.
function site(crew: number, outside: boolean, type: 'watch-tower' | 'house' | 'stone-wall') {
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 5, y: 8 }, disableAi: true, startingAge: 'imperial-age',
        startingResources: { food: 200, wood: 500, gold: 100, stone: 500 } },
      { owner: 2, townCenter: { x: 48, y: 28 }, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 10 }),
      ownedSpawn('barracks', 1, 4, 3, { vision: 4 }),
      ownedSpawn('town-center', 2, 48, 28, { vision: 4 }),
      ...[[11, 12], [12, 13], [13, 12]].map(([x, y]) => ownedSpawn('stone-wall', 1, x!, y!, { vision: 4 })),
      ...(outside ? [ownedSpawn('villager', 1, 12, 10, { vision: 6 })] : []),
      ...Array.from({ length: crew }, () => ownedSpawn('villager', 1, 12, 12, { vision: 6 })),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const workers = game.getEconomyState().units.filter(u => u.unitType === 'villager');
  game.selectUnitsByIds(workers.map(u => u.id));
  expect(game.beginBuildingPlacement(type)).toBe(true);
  expect(game.confirmBuildingPlacement(12, type === 'house' ? 10 : 11)).toBe(true);
  game.step(100);
  return { game, workers };
}

it.each([
  [1, false, 'watch-tower'], [12, false, 'watch-tower'], [3, true, 'watch-tower'], [1, false, 'house'],
] as const)('lets %i builders get out before work starts (another outside: %s, %s)', (crew, outside, type) => {
  const { game, workers } = site(crew, outside, type);
  for (let i = 0; i < 12; i++) game.step(100);
  const saved = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (const b of [game, saved]) {
    for (let i = 0; i < 1100; i++) b.step(100);
    const buildings = b.getEconomyState().buildings;
    expect(buildings.find(s => s.buildingType === type)?.isComplete).toBe(true);
    for (const { id } of workers) {
      expect(b.world.getComponent(id, 'position')).not.toEqual({ x: 12, y: 12 });
    }
    if (crew === 12) {
      const sides = workers.map(({ id }) => b.world.getComponent(id, 'position'));
      expect(sides).toEqual(expect.arrayContaining([{ x: 11, y: 11 }, { x: 13, y: 11 }, { x: 12, y: 10 }]));
    }
    expect(b.selectUnitsByIds(workers.map(u => u.id))).toBe(true);
    expect(b.beginBuildingPlacement('stable')).toBe(true);
    expect(b.getPlacementPreview(15, 10)?.isValid).toBe(true);
  }
});

it('leaves the chosen side of an intentional wall alone', () => {
  const { game, workers } = site(1, false, 'stone-wall');
  for (let i = 0; i < 200; i++) game.step(100);
  expect(game.world.getComponent(workers[0]!.id, 'position')).toEqual({ x: 12, y: 12 });
  expect(game.getEconomyState().buildings.find(b => b.x === 12 && b.y === 11)?.isComplete).toBe(true);
});
