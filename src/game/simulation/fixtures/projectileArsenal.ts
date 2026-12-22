import { createTerrainCell } from '../mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../prototypeScenario';
import type { UnitType } from '../types';
import { createGrassFixtureTerrain, ownedSpawn } from './common';

// The crews use their normal automatic attacks. Each target is the closest
// enemy and its whole footprint is inside the shooter's sight. Give both
// tiers of each weapon the same range so their flight times match.
export function createProjectileArsenalFixture(seed: string): PrototypeScenario {
  const terrain = createGrassFixtureTerrain();
  for (let y = 5; y <= 16; y++) for (let x = 14; x <= 26; x++) {
    terrain[y]![x] = createTerrainCell(x, y, 'water');
  }
  const lanes = (
    shooters: UnitType[], x: number, top: number, range: number, target: UnitType = 'villager',
  ) => shooters.flatMap((unit, i) => {
    const y = top + 3 * i;
    return [
      ownedSpawn(unit, 1, x, y, { vision: range + 3 }),
      ownedSpawn(target, 2, x + range, y),
    ];
  });
  return {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 4, y: 30 }, startingAge: 'imperial-age', disableAi: true },
      { owner: 2, townCenter: { x: 52, y: 30 }, startingAge: 'imperial-age', disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 4, 30, { vision: 7 }),
      ownedSpawn('town-center', 2, 52, 30, { vision: 7 }),
      ...lanes(['fire-ship', 'fast-fire-ship'], 20, 10, 2, 'transport-ship'),
      ...lanes(['mameluke', 'elite-mameluke'], 20, 18, 3),
      ...lanes(['throwing-axeman', 'elite-throwing-axeman'], 20, 24, 3),
      ...lanes(['hand-cannoneer', 'janissary', 'elite-janissary', 'conquistador', 'elite-conquistador'], 34, 11, 6),
    ],
  };
}
