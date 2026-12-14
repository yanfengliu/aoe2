import type { Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { garrisonedByBuildingCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import type { GathererComponent } from '../../src/game/simulation/types';
import { codecSlotValue } from './saveBlobTestUtils';

const home = { x: 20, y: 12 };
const front = { x: 23, y: 16 };

function evacuation(mode: 'divided' | 'open' | 'pocket' | 'foreign' | 'human' | 'unsafe') {
  const human = mode === 'human';
  const owner = human ? 1 : 2, rival = human ? 2 : 1;
  const seed = 'divided-town';
  const wall = (x: number, y: number) => ownedSpawn('stone-wall', owner, x, y, { vision: 1 });
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: rival, townCenter: { x: 48, y: 28 }, disableAi: true },
      { owner, townCenter: home, difficulty: 'standard', disableAi: human,
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', rival, 48, 28, { vision: 4 }),
      ownedSpawn('town-center', owner, home.x, home.y, { vision: 9 }),
      ownedSpawn('villager', rival, 26, 14, { vision: 4 }),
      ownedSpawn('villager', owner, 19, 14, { vision: 4 }),
      ownedSpawn('farm', mode === 'foreign' ? rival : owner, 18, 14, { vision: 1 }),
      ...(mode === 'unsafe' ? [ownedSpawn('watch-tower', rival, 10, 14, { vision: 5 })] : []),
      ...(mode === 'open' ? [] : Array.from({ length: 24 }, (_, i) => wall(21, i < 11 ? i + 1 : i + 5))),
      ...(mode === 'pocket' ? [
        wall(19, 13), wall(19, 15), wall(18, 13), wall(18, 15), wall(17, 14),
      ] : []),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { world } = b;
  const { buildings, units } = b.getEconomyState();
  const town = buildings.find(s => s.owner === owner && s.buildingType === 'town-center')!.id;
  const worker = units.find(u => u.owner === owner)!.id;
  const visitor = units.find(u => u.owner === rival)!.id;
  const work = () => world.getComponent<GathererComponent>(worker, 'gatherer')!;
  world.runMaintenance(() => world.setComponent(worker, 'gatherer', { ...work(), desiredResource: 'food' }));
  if (human) {
    expect(b.selectEntityAtCell(19, 14)).toBe(true);
    expect(b.issueContextCommand(home.x, home.y, true)).toBe(true);
  }
  for (let i = 0; i < 6; i++) b.step(100);
  expect(new Map(codecSlotValue(b.saveGame(), garrisonedByBuildingCodec)).get(town)).toEqual([worker]);
  world.runMaintenance(() => world.setPosition(visitor, { x: 46, y: 25 }));
  if (human) {
    expect(b.selectEntityAtCell(home.x, home.y)).toBe(true);
    expect(b.issueAction('ungarrison')).toBe(true);
  }
  const position = () => world.getComponent<Position>(worker, 'position');
  for (let i = 0; i < 180 && !position(); i++) b.step(100);
  return { exit: position(), b, work };
}

describe('returning computer villagers to nearby work', () => {
  it('lets the worker out beside its farm when a wall splits the town', () => {
    const { exit, b, work } = evacuation('divided');
    expect(exit).toEqual({ x: 19, y: 14 });
    for (let i = 0; i < 10; i++) b.step(100);
    expect(work().task).toBe('gathering');
  });

  it('respects a player ungarrison order on the same divided map', () => {
    expect(evacuation('human').exit).toEqual(front);
  });

  it.each(['open', 'pocket', 'foreign', 'unsafe'] as const)('keeps the usual exit for the %s case', mode => {
    expect(evacuation(mode).exit).toEqual(front);
  });
});
