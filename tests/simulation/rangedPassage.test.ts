import { expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

const seed = 'underpass';

function passage(post: 'archer' | 'monk' | 'mangonel', teuton: boolean) {
  const terrain = createGrassFixtureTerrain();
  for (let x = 10; x <= 16; x++) {
    setTerrainKind(terrain, x, 11, 'forest');
    setTerrainKind(terrain, x, 9, 'forest');
  }
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 5, y: 8 }, disableAi: true },
      { owner: 2, townCenter: { x: 48, y: 28 }, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 8 }),
      ownedSpawn('town-center', 2, 48, 28, { vision: 4 }),
      ownedSpawn(post, 1, 12, 10, { vision: 8 }),
      ownedSpawn('villager', 1, 10, 10, { vision: 5 }),
      post !== 'monk' ? ownedSpawn('barracks', 2, 14, 6, { vision: 3 })
        : ownedSpawn('knight', 1, teuton ? 19 : 15, 10, { startHp: 10 }),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', {
    scenario, civilizationsByOwner: teuton ? new Map([[1, 'Teutons']]) : undefined,
  }).saveGame();
  return createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
}

it.each(['archer', 'monk', 'Teuton monk', 'mangonel'] as const)('walks past a friendly %s already in range, even on reload', post => {
  const kind = post === 'Teuton monk' ? 'monk' : post;
  const game = passage(kind, post === 'Teuton monk');
  const { units, buildings } = game.getEconomyState();
  const guard = units.find(u => u.unitType === kind)!.id;
  const walker = units.find(u => u.unitType === 'villager')!.id;
  const target = kind !== 'monk' ? buildings.find(b => b.buildingType === 'barracks')!.id
    : units.find(u => u.unitType === 'knight')!.id;
  const before = game.getEntityHealth(target)!.currentHp;
  game.selectEntityById(guard);
  if (kind === 'mangonel') expect(game.issueAttackGroundCommand(12, 5)).toBe(true);
  else expect(game.issueContextCommandAtEntity(target)).toBe(true);
  game.step(100);
  game.selectEntityById(walker);
  expect(game.issueMoveCommand(16, 10)).toBe(true);
  for (let tick = 0; tick < 12; tick++) game.step(100);
  const loaded = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  for (const b of [game, loaded]) {
    let fired = false;
    for (let tick = 0; tick < 83; tick++) {
      b.step(100);
      if (b.getInFlightProjectiles().some(s => s.attackerId === guard && s.launchTick > 13)) fired = true;
    }
    expect(b.world.getComponent(guard, 'position')).toEqual({ x: 12, y: 10 });
    if (kind === 'mangonel') expect(fired).toBe(true);
    else {
      const hp = b.getEntityHealth(target)!;
      expect(hp.currentHp).toBeGreaterThan(0);
      expect(hp.currentHp).toBeLessThan(hp.maxHp);
      if (kind === 'archer') expect(hp.currentHp).toBeLessThan(before);
      else expect(hp.currentHp).toBeGreaterThan(before);
    }
    expect(b.world.getComponent(walker, 'position')).toEqual({ x: 16, y: 10 });
  }
});
