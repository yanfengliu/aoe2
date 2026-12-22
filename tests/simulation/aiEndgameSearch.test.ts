import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob } from './saveBlobTestUtils';

function survivor({
  x = 9, y = 33, soldiers = 14, hasHouse = false, island = false, otherShore = false,
  wall = undefined as { x: number; y: number } | undefined,
} = {}) {
  const seed = 'gold-rush-survivor';
  const terrain = createGrassFixtureTerrain();
  if (island) terrain.forEach((row, j) => { row[19] = createTerrainCell(19, j, 'water'); });
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 9, y: 6 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 43, y: 21 }, team: 2, startingAge: 'castle-age',
        startingResources: { wood: 0, food: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 37, y: 4 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('villager', 1, x, y, { vision: 3 }),
      ...(hasHouse ? [ownedSpawn('house', 1, 24, 17)] : []),
      ownedSpawn('town-center', 2, 43, 21),
      ownedSpawn('town-center', 3, 37, 4),
      ownedSpawn('villager', 3, 8, 8),
      ...Array.from({ length: soldiers }, (_, i) => ownedSpawn('pikeman', 2, 4 + i % 5, 3 + Math.floor(i / 5), { vision: 4 })),
      ...(otherShore ? [ownedSpawn('knight', 2, 34, 2), ownedSpawn('galley', 2, 19, 12)] : []),
      ...(wall ? [ownedSpawn('palisade-wall', 1, wall.x, wall.y)] : []),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const snapshot = createWorld(seed, map, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame: snapshot, renderProjection: 'on-read' });
  const { units, buildings } = game.getEconomyState();
  const enemy = units.find(u => u.owner === 1)!.id;
  const house = buildings.find(b => b.owner === 1)?.id;
  const moves = (source = game.pendingCommands) => source.filter(c => c.type === 'unit.move')
    .map(c => c.data as { unitId: number; target: { x: number; y: number } });
  // The last villager can fight back. Check only the searching army's orders.
  const soldiersById = new Set(units.filter(u => u.owner === 2).map(u => u.id));
  const attacks = () => game.pendingCommands.filter(c =>
    c.type === 'unit.attack' && soldiersById.has((c.data as { unitId: number }).unitId))
    .map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { game, moves, attacks, enemy, house, snapshot, seed };
}

describe('computer exploration once the last enemy building falls', () => {
  it('does not send the army to an unseen wall, or give it away by avoiding its cell', () => {
    const open = survivor();
    open.game.step(100);
    const stops = open.moves();
    expect(stops.length).toBeGreaterThan(1);
    const wall = stops[1]!.target;
    const walled = survivor({ wall });
    walled.game.step(100);
    expect(walled.game.isCellVisibleForOwner(2, wall.x, wall.y)).toBe(false);
    expect(walled.attacks()).toEqual([]);
    expect(walled.moves()).toEqual(stops);
  });

  it('sends a few scouts to different unseen places, independent of the hidden survivor', () => {
    const a = survivor(), b = survivor({ x: 55, y: 2 });
    for (const s of [a, b]) {
      s.game.step(100);
      expect(s.attacks()).toEqual([]);
      const destinations = s.moves().map(m => m.target);
      expect(destinations.length).toBeGreaterThan(1);
      expect(destinations.length).toBeLessThanOrEqual(8);
      expect(new Set(destinations.map(t => t.x + ',' + t.y)).size).toBe(destinations.length);
      expect(destinations.every(p => !s.game.isCellVisibleForOwner(2, p.x, p.y))).toBe(true);
    }
    expect(a.moves()).toEqual(b.moves());
  });

  it('finds the last villager on the far side of the old base and completes conquest', () => {
    const { game, moves, attacks, enemy } = survivor();
    expect(game.isCellVisibleForOwner(2, 9, 33)).toBe(false);
    let seen = false, pursued = false;
    const sent = new Set<number>();
    for (let tick = 0; tick < 5600 && game.getMatchState().outcome === 'running'; tick++) {
      game.step(100);
      const at = game.world.getComponent<{ x: number; y: number }>(enemy, 'position');
      seen ||= !!at && game.isCellVisibleForOwner(2, at.x, at.y);
      for (const { unitId } of moves()) sent.add(unitId);
      for (const target of attacks()) {
        expect(target).toBe(enemy);
        expect(seen).toBe(true);
        pursued = true;
      }
    }
    expect(sent.size).toBeGreaterThan(0);
    expect(sent.size).toBeLessThanOrEqual(8);
    expect(pursued).toBe(true);
    expect(game.getMatchState().outcome).toBe('defeat');
    expect(game.getHudState().engineHalted).toBeFalsy();
  });

  it('keeps each search on reachable ground, even on a narrow island', () => {
    const { game, moves } = survivor({ island: true, x: 49, y: 1 });
    game.step(100);
    expect(moves().length).toBeGreaterThan(0);
    expect(moves().every(m => m.target.x < 19)).toBe(true);
  });

  it('covers both islands and the channel, even when the first eight soldiers are together', () => {
    const { game, moves } = survivor({ x: 49, y: 1, island: true, otherShore: true });
    game.step(100);
    expect(moves()).toHaveLength(8);
    const types = new Map(game.getEconomyState().units.map(u => [u.id, u.unitType]));
    const stops = new Map(moves().map(m => [types.get(m.unitId), m.target.x]));
    expect(stops.get('knight')).toBeGreaterThan(19);
    expect(stops.get('pikeman')).toBeLessThan(19);
    expect(stops.get('galley')).toBe(19);
  });

  it('makes the same search decisions after saving mid-march', () => {
    const { game, seed, moves } = survivor({ x: 49, y: 1, island: true });
    for (let i = 0; i < 128; i++) game.step(100);
    const restored = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    let orders = 0;
    for (let i = 0; i < 350; i++) {
      game.step(100);
      restored.step(100);
      expect(moves(restored.pendingCommands)).toEqual(moves());
      orders += moves().length;
    }
    expect(orders).toBeGreaterThan(0);
  });

  it('keeps the ordinary group threshold and leaves small groups at home', () => {
    const { game, moves, attacks } = survivor({ soldiers: 6 });
    game.step(100);
    expect(moves()).toEqual([]);
    expect(attacks()).toEqual([]);
  });

  it('continues to use the last building first', () => {
    const { game, moves, attacks, house } = survivor({ hasHouse: true });
    game.step(100);
    expect(moves()).toEqual([]);
    expect(house).toBeDefined();
    expect(new Set(attacks())).toEqual(new Set([house]));
  });

  it('still attacks immediately if somebody is already visible', () => {
    const { game, moves, attacks, enemy } = survivor({ x: 6, y: 8 });
    game.step(100);
    expect(moves()).toEqual([]);
    expect(new Set(attacks())).toEqual(new Set([enemy]));
  });

  it('does not introduce search moves when replaying historical decisions', () => {
    const { snapshot, seed, moves } = survivor();
    const replay = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), asSchema2Blob(snapshot), 'replay');
    replay.world.step();
    expect(moves(replay.pendingCommands)).toEqual([]);
  });
});
