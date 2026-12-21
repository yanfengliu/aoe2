import { expect, it } from 'vitest';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { placeCampWithVillagers, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';

const seed = 'naval-fixture';

function runBuilders(game: Bridge, barracksX: number, queued?: { x: number; y: number }) {
  const [worker, other] = villagerIdsOf(game, 1) as [number, number];
  const initial = game.getEntityHealth(worker)!.currentHp;
  game.selectEntityById(other);
  expect(game.beginBuildingPlacement('barracks')).toBe(true);
  expect(game.confirmBuildingPlacement(barracksX, 16)).toBe(true);
  game.step(100);
  if (queued) {
    expect(game.beginBuildingPlacement('house')).toBe(true);
    expect(game.confirmBuildingPlacement(queued.x, queued.y, { queue: true })).toBe(true);
    game.step(100);
  }
  placeCampWithVillagers(game, [worker], { x: 16, y: 16 }, 'house');
  game.step(100);
  const buildings = () => game.getEconomyState().buildings;
  expect(stepUntil(game, () => buildings().some(b => b.buildingType === 'house' && b.x === 16 && b.isComplete), 330)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
  return { worker, initial, buildings };
}

// A House blocks the straight walk to the Barracks. The northern
// approach goes through (17,15) within range of the Watch Tower.
function finishHouse(ford = false) {
  const scene = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(scene.width, scene.height);
  const terrain = createGrassFixtureTerrain();
  if (ford) {
    for (let y = 0; y < scene.height; y++) {
      if (y !== 15) setTerrainKind(terrain, 18, y, 'water');
    }
  }
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scene, terrain,
    spawns: [
      ownedSpawn('town-center', 1, 10, 12, { vision: 10 }),
      ownedSpawn('villager', 1, 15, 16, { vision: 9 }),
      ownedSpawn('villager', 1, 23, 17, { vision: 6 }),
      ownedSpawn('watch-tower', 2, 17, 8, { vision: 12 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { worker, initial, buildings } = runBuilders(game, 20, ford ? { x: 14, y: 20 } : undefined);
  const site = buildings().find(b => b.buildingType === 'barracks')!.id;
  return { game, worker, initial, site };
}

function atWork(game: Bridge, worker: number, site: number) {
  const unit = game.getRenderState().entities.find(e => e.id === worker);
  return unit?.activeVerb === 'building' && unit.workTarget?.id === site;
}

it.each([false, true])('reaches the other crew through a reload (direct order: %s)', direct => {
  const { game, worker, initial, site } = finishHouse();
  if (direct) {
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(site)).toBe(true);
  }
  for (let i = 0; i < 10; i++) game.step(100);
  const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (let t = 0; t < 110; t++) b.step(100);
  expect(atWork(b, worker, site)).toBe(true);
  expect(b.world.getComponent(worker, 'position')?.x).toBeGreaterThanOrEqual(19);
  const hp = b.getEntityHealth(worker)!.currentHp;
  if (direct) expect(hp).toBeLessThan(initial);
  else expect(hp).toBe(initial);
});

it('works on an unattended site when the only way to join a crew is under fire', () => {
  const { game, worker, initial } = finishHouse(true);
  const nearerBank = game.getEconomyState().buildings.find(b => b.x === 14)!.id;
  for (let i = 0; i < 125; i++) game.step(100);
  expect(atWork(game, worker, nearerBank)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
});

it('remembers how to reach the other crew after shelter and Back to Work', () => {
  const { game, worker, initial, site } = finishHouse();
  const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!.id;
  game.selectEntityById(worker);
  expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
  expect(stepUntil(game, () => !game.world.getComponent(worker, 'position'), 160)).toBe(true);
  game.selectEntityById(tc);
  expect(game.issueAction('back-to-work')).toBe(true);
  for (let t = 0; t < 129; t++) game.step(100);
  expect(atWork(game, worker, site)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
});

it('keeps a later Shift order even if the player chose an exposed site', () => {
  const { game, worker, initial } = finishHouse();
  game.selectEntityById(worker);
  expect(game.beginBuildingPlacement('house')).toBe(true);
  expect(game.confirmBuildingPlacement(16, 13, { queue: true })).toBe(true);
  game.step(100);
  const next = game.getEconomyState().buildings.find(b => b.x === 16 && b.y === 13)!.id;
  for (let i = 0; i < 140; i++) game.step(100);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
  const worked = () => game.getEconomyState().buildings.some(b => b.id === next && b.buildProgressTicks > 0);
  expect(stepUntil(game, worked, 430)).toBe(true);
});

// Completing the first House leaves one way out, across the queued
// House. The two trees block the other exits on this side of the plot.
function trappedBuilder(tower: number, direct = false) {
  const scene = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(scene.width, scene.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scene, terrain: createGrassFixtureTerrain(),
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 12 }),
      ownedSpawn('villager', 1, 15, 16, { vision: 9 }),
      ownedSpawn('villager', 1, 27, 17, { vision: 6 }),
      ownedSpawn('watch-tower', 2, tower, 8, { vision: 12 }),
      gaiaSpawn('tree', 15, 15, { amount: 100 }),
      gaiaSpawn('tree', 15, 17, { amount: 100 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { worker, initial, buildings } = runBuilders(game, 24, { x: 13, y: 16 });
  const site = buildings().find(b => b.buildingType === 'house' && b.x === 13)!;
  expect(site.buildProgressTicks).toBe(0);
  if (direct) {
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(site.id)).toBe(true);
  }
  return { game, worker, initial, site: site.id };
}

it.each([false, true])('only enters a covered foundation on player orders (direct: %s)', direct => {
  const { game, worker, initial, site } = trappedBuilder(14, direct);
  for (let i = 0; i < 66; i++) game.step(100);
  const health = game.getEntityHealth(worker)?.currentHp;
  if (direct) {
    expect(health).toBeLessThan(initial);
    expect(atWork(game, worker, site)).toBe(true);
  } else {
    expect(health).toBe(initial);
    expect(game.world.getComponent(worker, 'position')).toMatchObject({ x: 15, y: 16 });
    expect(game.getEconomyState().units.find(u => u.id === worker)?.task).toBe('idle');
  }
});

it('walks through the unstarted house to a safe working side, even across a reload', () => {
  // One tile west, the tower covers the north approach but the south is safe.
  const { game, worker, initial, site } = trappedBuilder(13);
  for (let i = 0; i < 17; i++) game.step(100);
  const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (let i = 0; i < 125; i++) b.step(100);
  expect(b.getEntityHealth(worker)?.currentHp).toBe(initial);
  expect(b.getEconomyState().buildings.find(s => s.id === site)?.buildProgressTicks).toBeGreaterThan(75);
  expect(b.world.getComponent(worker, 'position')).toMatchObject({ y: 18 });
  expect(atWork(b, worker, site)).toBe(true);
});
