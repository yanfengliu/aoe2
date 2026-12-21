import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createAutoMineCampFixture } from '../../src/game/simulation/fixtures/construction';
import {
  CAMP_NEAREST_ANCHOR, gathererOf, mineIdAt, placeCampWithVillagers,
  stepUntil, stepUntilCampComplete, villagerIdsOf,
} from './postConstructionAutoGatherTestKit';

const seed = 'auto-mine-camp-fixture';

function start(reason: 'trees' | 'enemy arrows' | 'fog' | 'no alternative') {
  const scene = createAutoMineCampFixture(seed);
  const visibility = new LayeredVisibilityMap(scene.width, scene.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scene,
    spawns: [
      ownedSpawn('town-center', 1, 8, 8, { vision: reason === 'fog' ? 11 : 17 }),
      ownedSpawn('villager', 1, 6, 14, { vision: 4 }),
      ownedSpawn('villager', 1, 7, 14, { vision: 4 }),
      ownedSpawn('villager', 1, 8, 14, { vision: 4 }),
      ownedSpawn('town-center', 2, reason === 'enemy arrows' ? 24 : 34, 14, { vision: 8 }),
      reason === 'fog' ? gaiaSpawn('gold-mine', 23, 15, { amount: 400 }) : gaiaSpawn('gold-mine', 18, 14, { amount: 400 }),
      ...(reason === 'no alternative' || reason === 'fog' ? [] : [gaiaSpawn('stone-mine', 14, 18, { amount: 400 })]),
      ...(reason === 'enemy arrows' || reason === 'fog' ? [] : [
        gaiaSpawn('tree', 17, 14, { amount: 100 }),
        gaiaSpawn('tree', 19, 14, { amount: 100 }),
        gaiaSpawn('tree', 18, 13, { amount: 100 }),
        gaiaSpawn('tree', 18, 15, { amount: 100 }),
      ]),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const [first, second, last] = villagerIdsOf(game, 1);
  const crew = [first!, second!];
  placeCampWithVillagers(game, crew, CAMP_NEAREST_ANCHOR);
  if (reason === 'no alternative') {
    for (let t = 0; t < 145; t++) game.step(100);
    placeCampWithVillagers(game, [last!], { x: 16, y: 11 }, 'house');
  }
  stepUntilCampComplete(game, CAMP_NEAREST_ANCHOR);
  return { game, crew };
}

it.each(['trees', 'enemy arrows'] as const)('takes reachable stone when %s rule out the closest gold', reason => {
  const { game, crew } = start(reason);
  const stone = mineIdAt(game, 14, 18);
  const before = game.getHudState().playerResources.stone;
  const restored = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (const b of [game, restored]) {
    b.step(100);
    for (const id of crew) expect(gathererOf(b, id).targetResourceId).toBe(stone);
    expect(stepUntil(b, () => b.getHudState().playerResources.stone > before, 560)).toBe(true);
  }
});

it('helps a nearby House crew if every mine is cut off', () => {
  const { game, crew } = start('no alternative');
  const house = game.getEconomyState().buildings.find(b => b.buildingType === 'house')!;
  expect(house.isComplete).toBe(false);
  expect(stepUntil(game, () => {
    const helping = game.getRenderState().entities.filter(e => e.activeVerb === 'building' && e.workTarget?.id === house.id);
    return crew.every(id => helping.some(e => e.id === id));
  }, 160)).toBe(true);
});

it('does not discover an unseen gold mine for the player when the camp finishes', () => {
  const { game, crew } = start('fog');
  const id = mineIdAt(game, 23, 15);
  expect(game.getRenderState().entities.some(entity => entity.id === id)).toBe(false);
  for (let t = 0; t < 20; t++) game.step(100);
  for (const worker of crew) expect(gathererOf(game, worker).targetResourceId).toBeNull();
});
