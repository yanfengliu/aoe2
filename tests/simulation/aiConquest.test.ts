import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob } from './saveBlobTestUtils';

function siege({ sight = true, houseX = 36, cut = false, pass = false, hidden = false, villager = false, threat = false, wall = false, island = false } = {}) {
  const seed = 'last-conquest-building';
  const terrain = createGrassFixtureTerrain();
  if (island) {
    for (const [x, y] of [[10, 12], [11, 11], [12, 12], [11, 13]] as const) {
      terrain[y]![x] = createTerrainCell(x, y, 'water');
    }
  }
  if (cut) terrain.forEach((row, y) => { row[22] = createTerrainCell(22, y, 'water'); });
  if (pass) terrain[12]![22] = createTerrainCell(22, 12, 'grass');
  const scenario: PrototypeScenario = {
    seed, terrain, width: MAP_WIDTH, height: MAP_HEIGHT,
    starts: [
      { owner: 1, townCenter: { x: 42, y: 7 }, disableAi: true, team: 1 },
      { owner: 2, townCenter: { x: 4, y: 27 }, startingAge: 'castle-age', team: 2,
        startingResources: { wood: 0, food: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 52, y: 30 }, disableAi: true, team: 2 },
    ],
    spawns: [
      ownedSpawn('town-center', 2, 4, 27),
      ownedSpawn('knight', 2, 8, 12, { vision: 5 }),
      ownedSpawn('trade-cart', 2, 36, 9, { vision: sight ? 8 : 1 }),
      ownedSpawn('house', 3, 34, 10),
      ownedSpawn('house', 1, 31, 12, { unstartedFoundation: true }),
      ...(wall ? [ownedSpawn('stone-gate', 1, 32, 11)] : []),
      ...(island ? [ownedSpawn('stone-wall', 1, 11, 12)] : []),
      ownedSpawn('house', 1, houseX, 12, { startHp: 15 }),
      ...(villager ? [ownedSpawn('villager', 1, 50, 31)] : []),
      ...(hidden ? [ownedSpawn('stone-wall', 1, 22, 12)] : []),
      ...(threat ? [ownedSpawn('pikeman', 1, 11, 12)] : []),
    ],
  };
  const sightMap = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, sightMap, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, buildings } = game.getEconomyState();
  const soldier = units.find(u => u.unitType === 'knight')!.id;
  const goal = buildings.find(b => b.owner === 1 && b.x === houseX)!.id;
  const attacks = (source = game.pendingCommands) => source
    .filter(c => c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === soldier)
    .map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { seed, game, savedGame, goal, attacks, soldier };
}

describe('the last enemy buildings after the loss of every enemy Town Center', () => {
  it('lets a small group finish a reachable sighted house and leave the enemy gate standing', () => {
    const { game, goal, attacks } = siege({ wall: true });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 36, 12)).toBe(true);
    expect(attacks()).toEqual([goal]);
    for (let i = 0; i < 600 && game.getMatchState().outcome === 'running'; i++) game.step(100);
    expect(game.getMatchState()).toMatchObject({ outcome: 'defeat', winCondition: 'conquest' });
    expect(game.getEconomyState().buildings.some(b => b.buildingType === 'stone-gate')).toBe(true);
  });

  it('passes an isolated wall in plain sight when the last house is reachable', () => {
    const { game, goal, attacks } = siege({ island: true });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 11, 12)).toBe(true);
    expect(attacks()).toEqual([goal]);
    for (let i = 0; i < 650 && game.getMatchState().outcome === 'running'; i++) game.step(100);
    expect(game.getMatchState().outcome).toBe('defeat');
    expect(game.getEconomyState().buildings.some(b => b.buildingType === 'stone-wall')).toBe(true);
  });

  it('does not infer a hidden villager or aim at an unseen structure', () => {
    for (const villager of [false, true]) {
      const observed = siege({ villager });
      observed.game.step(100);
      expect(observed.game.isCellVisibleForOwner(2, 50, 31)).toBe(false);
      expect(observed.attacks()).toEqual([observed.goal]);
      for (const houseX of [36, 49]) {
        const hidden = siege({ sight: false, houseX, villager });
        hidden.game.step(100);
        expect(hidden.game.isCellVisibleForOwner(2, houseX, 12)).toBe(false);
        expect(hidden.attacks()).toEqual([]);
      }
    }
  });

  it('keeps a knight on the near bank if there is no approach to the sighting', () => {
    const { game, attacks } = siege({ cut: true });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 36, 12)).toBe(true);
    expect(attacks()).toEqual([]);
  });

  it('commits to the same sighted objective whether or not an unseen wall closes the pass', () => {
    for (const hidden of [false, true]) {
      const { game, attacks, goal } = siege({ cut: true, pass: true, hidden });
      game.step(100);
      expect(game.isCellVisibleForOwner(2, 36, 12)).toBe(true);
      expect(game.isCellVisibleForOwner(2, 22, 12)).toBe(false);
      expect(attacks(), 'hidden wall ' + hidden).toEqual([goal]);
    }
  });

  it('answers nearby danger before joining a distant fight', () => {
    const { game, attacks } = siege({ threat: true });
    const defender = game.getEconomyState().units.find(u => u.unitType === 'pikeman')!.id;
    game.step(100);
    expect(attacks()).toEqual([defender]);
  });

  it('preserves a march that is already underway', () => {
    const { game, soldier, attacks } = siege();
    expect(game.world.submitWithResult('unit.move', { unitId: soldier, target: { x: 8, y: 24 } }).accepted).toBe(true);
    game.step(100);
    expect(attacks()).toEqual([]);
  });

  it('keeps historical decisions in a legacy replay', () => {
    // Earlier recordings used global sight without filtering blocked approaches.
    const { seed, savedGame, attacks, goal } = siege({ cut: true });
    const replay = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), asSchema2Blob(savedGame), 'replay');
    replay.world.step();
    expect(attacks(replay.pendingCommands)).toEqual([goal]);
  });
});
