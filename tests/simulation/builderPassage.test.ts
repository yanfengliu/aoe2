import { expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

const seed = 'builder-underpass';

type Job = 'build' | 'house' | 'battering-ram';

function workSite(job: Job) {
  const terrain = createGrassFixtureTerrain();
  for (let x = 10; x <= 16; x++) {
    setTerrainKind(terrain, x, 11, 'forest');
    if (x !== 12 && (job === 'battering-ram' || x !== 13)) setTerrainKind(terrain, x, 9, 'forest');
  }
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 5, y: 8 }, disableAi: true,
        startingResources: { food: 200, wood: 200, gold: 100, stone: 100 } },
      { owner: 2, townCenter: { x: 48, y: 28 }, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 8 }),
      ownedSpawn('town-center', 2, 48, 28, { vision: 4 }),
      ownedSpawn('villager', 1, 12, 10, { vision: 8 }),
      ownedSpawn('villager', 1, 10, 10, { vision: 5 }),
      ...(job === 'build' ? [] : [ownedSpawn(job, 1, 12, job === 'house' ? 8 : 9, { startHp: 40 })]),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  return createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
}

it.each(['build', 'house', 'battering-ram'] as const)(
  'keeps the passage open beside a working villager during %s and after reload', job => {
    const game = workSite(job);
    const economy = game.getEconomyState();
    const builder = economy.units.find(u => u.unitType === 'villager' && u.x === 12)!.id;
    const traveller = economy.units.find(u => u.x === 10)!.id;
    game.selectEntityById(builder);
    if (job === 'build') {
      expect(game.beginBuildingPlacement('house')).toBe(true);
      expect(game.confirmBuildingPlacement(12, 8)).toBe(true);
    } else {
      const target = job === 'house' ? economy.buildings.find(b => b.buildingType === job)
        : economy.units.find(u => u.unitType === job);
      expect(game.issueContextCommandAtEntity(target!.id)).toBe(true);
    }
    game.step(100);
    game.selectEntityById(traveller);
    expect(game.issueMoveCommand(16, 10)).toBe(true);
    for (let i = 0; i < 12; i++) game.step(100);
    const loaded = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (const b of [game, loaded]) {
      for (let i = 0; i < 80; i++) b.step(100);
      // A six-cell walk fits inside ten seconds. The other worker is still using the hammer.
      expect(b.world.getComponent(traveller, 'position')).toEqual({ x: 16, y: 10 });
      expect(b.world.getComponent(builder, 'position')).toEqual({ x: 12, y: 10 });
      const work = b.getRenderState().entities.find(e => e.id === builder)!;
      expect(work.activeVerb).toBe('building');
      const hp = b.getEntityHealth(work.workTarget!.id)!;
      expect(hp.currentHp).toBeGreaterThan(40);
      expect(hp.currentHp).toBeLessThan(hp.maxHp);
    }
  },
);
