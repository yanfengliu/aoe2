import type { Position, VisibilityMapState } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { lastSeenStaticCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario, type ScenarioSpawnSpec } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../../src/game/simulation/replay/replayWorldContext';
import { worldStateOf } from './saveBlobTestUtils';

type Game = ReturnType<typeof createSimulationBridge>;
const seed = 'scout-firing-line';
const box = { minX: 31, maxX: 51, minY: 12, maxY: 28 };
const options = { renderProjection: 'on-read' } as const;

function scenarioAt(start: Position, trapped = false, threat?: ScenarioSpawnSpec) {
  const terrain = createGrassFixtureTerrain();
  if (trapped) {
    terrain[10][50] = createTerrainCell(50, 10, 'water');
    terrain[11][50] = createTerrainCell(50, 11, 'water');
    terrain[11][51] = createTerrainCell(51, 11, 'forest');
  }
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 8, y: 8 }, disableAi: true },
      { owner: 2, townCenter: { x: 41, y: 20 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 8, 8, { vision: 7 }),
      ownedSpawn('house', 1, 2, 30),
      ownedSpawn('town-center', 2, 41, 20, { vision: 7 }),
      ownedSpawn('scout', 2, start.x, start.y, {
        vision: 6, velocity: { dx: -1, dy: 1 }, wanderBounds: box,
      }),
      ...(threat ? [threat] : []),
    ],
  };
  const initial = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', { scenario });
  const savedGame = initial.saveGame();
  const vision = worldStateOf(savedGame)['aoe2.visibility'] as VisibilityMapState;
  const explored = vision.players.find(([owner]) => owner === 2)![1].explored;
  // In the first case the big gap is behind the enemy town. A smaller
  // discovery to the east remains within the search radius. In the second
  // case all ground is known, so the scout has only its patrol to resume.
  const known = new Set(explored);
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const gap = (x <= 13 && y <= 12) || (x === 30 && y === 14);
      if (trapped || !gap) known.add(y * MAP_WIDTH + x);
    }
  }
  explored.splice(0, explored.length, ...[...known].sort((a, b) => a - b));
  const game = createSimulationBridge(seed, { ...options, savedGame });
  const id = game.getEconomyState().units.find(u => u.unitType === 'scout')!.id;
  const town = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
  return { game, id, town };
}

function move(game: Pick<Game, 'pendingCommands'>, id: number) {
  for (const c of game.pendingCommands) {
    if (c.type === 'unit.move' && c.data.unitId === id) return c.data.target as { x: number; y: number };
  }
  return undefined;
}

function remembersTown(game: Game, id: number) {
  const rows = game.world.getState(lastSeenStaticCodec.slot) as ReturnType<typeof lastSeenStaticCodec.serialize>;
  return lastSeenStaticCodec.deserialize(rows).get(2)?.has(id) ?? false;
}

describe('a scout returning from the frontier', () => {
  it('stays clear of a Town Center after escaping beyond sight, including across a load', () => {
    const { game, id, town } = scenarioAt({ x: 15, y: 14 });
    game.step(100);
    expect(move(game, id)).toEqual({ x: 18, y: 14 });
    game.step(2900);
    expect(game.isCellVisibleForOwner(2, 11, 11)).toBe(false);
    expect(remembersTown(game, town)).toBe(true);
    const loaded = createSimulationBridge(seed, { ...options, savedGame: game.saveGame() });
    loaded.world.runMaintenance(() => loaded.world.destroyEntity(town));
    for (const b of [game, loaded]) {
      b.step(100);
      expect(remembersTown(b, town)).toBe(true);
      const next = move(b, id)!;
      expect(next).toBeDefined();
      expect(Math.max(0, next.x - 11) + Math.max(0, next.y - 11)).toBeGreaterThan(7);
    }
    expect(move(loaded, id)).toEqual(move(game, id));
    loaded.world.runMaintenance(() => loaded.world.setComponent(id, 'visionSource', { playerId: 2, radius: 16 }));
    loaded.step(100);
    expect(loaded.isCellVisibleForOwner(2, 11, 11)).toBe(true);
    expect(remembersTown(loaded, town)).toBe(false);
  });

  it('expands explored ground over two former retreat cycles', () => {
    const { game, id } = scenarioAt({ x: 15, y: 14 });
    function known() {
      const state = game.world.getState('aoe2.visibility') as unknown as VisibilityMapState;
      return state.players.find(([owner]) => owner === 2)![1].explored.length;
    }
    game.step(3000);
    const before = known();
    const destinations = new Set<string>();
    for (let tick = 0; tick < 420; tick++) {
      game.step(100);
      const next = move(game, id);
      if (next) {
        expect(Math.max(0, next.x - 11) + Math.max(0, next.y - 11)).toBeGreaterThan(7);
        destinations.add(next.x + ',' + next.y);
      }
    }
    expect(destinations.size).toBeGreaterThan(2);
    expect(known()).toBeGreaterThan(before);
  });

  it('can leave a clipped corner by walking away from its patrol before turning back', () => {
    const { game, id } = scenarioAt({ x: 51, y: 10 }, true);
    const route: Position[] = [];
    for (let tick = 0; tick < 180; tick++) {
      game.step(100);
      route.push({ ...game.world.getComponent<Position>(id, 'position')! });
    }
    expect(route.some(({ x, y }) => x > 51 || y < 10)).toBe(true);
    expect(route.some(({ x, y }) => x <= box.maxX && y >= box.minY)).toBe(true);
    expect(new Set(route.map(p => p.x + ',' + p.y)).size).toBeGreaterThan(5);
  });

  it('does not replace a walk already ordered out of a clipped corner', () => {
    const { game, id } = scenarioAt({ x: 51, y: 10 }, true);
    const target = { x: 51, y: 5 };
    expect(game.world.submitWithResult('unit.move', { unitId: id, target }).accepted).toBe(true);
    game.step(100);
    expect(move(game, id)).toBeUndefined();
    const rows = game.world.getState(unitCommandsCodec.slot) as ReturnType<typeof unitCommandsCodec.serialize>;
    expect(unitCommandsCodec.deserialize(rows).get(id)).toMatchObject({ type: 'move', target });
  });

  it.each(['wolf', 'archer'])('responds to a %s on the way back only within sight', kind => {
    const from = { x: 51, y: 10 };
    function next(y?: number) {
      const threat = y === undefined ? undefined : kind === 'wolf'
        ? gaiaSpawn('wolf', 52, y, { amount: 0 }) : ownedSpawn('archer', 1, 52, y, { vision: 4 });
      const { game, id } = scenarioAt(from, true, threat);
      if (y !== undefined) expect(game.isCellVisibleForOwner(2, 52, y)).toBe(y === 15);
      game.step(100);
      return move(game, id);
    }
    // Both positions cover the normal return point at (51,12).
    const baseline = next();
    expect(baseline).toEqual({ x: 51, y: 12 });
    expect(next(16)).toEqual(baseline);
    expect(next(15)).not.toEqual(baseline);
  });

  it('replays the previous choices in pre-change schema 3 recordings', () => {
    const first = scenarioAt({ x: 15, y: 14 });
    first.game.step(3000);
    const returning = createReplayWorldOnly(first.game.saveGame().worldSnapshot, { legacyMatchRules: true });
    returning.step();
    expect(move(getReplayWorldContext(returning)!, first.id)).toEqual({ x: 12, y: 14 });

    const second = scenarioAt({ x: 51, y: 10 }, true);
    const pinned = createReplayWorldOnly(second.game.saveGame().worldSnapshot, { legacyMatchRules: true });
    for (let t = 0; t < 90; t++) pinned.step();
    expect(pinned.getComponent(second.id, 'position')).toEqual({ x: 51, y: 10 });
  });
});
