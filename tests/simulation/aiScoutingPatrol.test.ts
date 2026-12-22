import type { Position, VisibilityMapState } from 'civ-engine';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { scoutPatrolLeg } from '../../src/game/simulation/bridge/systems/aiScoutRoute';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../../src/game/simulation/replay/replayWorldContext';
import { worldStateOf } from './saveBlobTestUtils';

// Each pocket has room to turn within the box. The exit needs a different
// heading or a step beyond the moving edge. All other ground is grass.
const pockets = [
  {
    name: 'river bend', x: 9, y: 32, fineX: 36, fineY: 128, dx: -1, dy: 1,
    box: { minX: 38, maxX: 58, minY: 16, maxY: 32 }, left: 7, top: 30,
    rows: ['wwww', 'ww.w', 'ww.w', '...w'],
  },
  {
    name: 'tree line', x: 2, y: 14, fineX: 10, fineY: 57, dx: 1, dy: -1,
    box: { minX: 31, maxX: 51, minY: 12, maxY: 28 }, left: 0, top: 13,
    rows: ['.ffff', '...ff', '...ff', '..wwf'],
  },
  {
    name: 'home strip', x: 2, y: 9, fineX: 8, fineY: 36, dx: 1, dy: -1,
    box: { minX: 0, maxX: 18, minY: 0, maxY: 16 }, left: 0, top: 6,
    rows: ['ww.f..f', 'w..f...', 'ww.....', '.w.....', 'ff..fff', '.wf.f..', 'wff.fff'],
  },
];
const seed = 'patrol-return';
const fast = { renderProjection: 'on-read' } as const;

function patrol(p: typeof pockets[number], occupied = false) {
  const terrain = createGrassFixtureTerrain();
  p.rows.forEach((row, j) => [...row].forEach((kind, i) => {
    const x = p.left + i, y = p.top + j;
    if (kind !== '.') terrain[y][x] = createTerrainCell(x, y, kind === 'w' ? 'water' : 'forest');
  }));
  const town = p.box.minX === 0 ? { x: 8, y: 8 } : { x: 41, y: 20 };
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [{ owner: 1, townCenter: { x: 31, y: 3 }, disableAi: true }, { owner: 2, townCenter: town }],
    spawns: [
      ownedSpawn('town-center', 1, 31, 3, { vision: 7 }),
      ownedSpawn('town-center', 2, town.x, town.y, { vision: 7 }),
      ownedSpawn('scout', 2, p.x, p.y, {
        vision: 6, velocity: { dx: p.dx, dy: p.dy }, wanderBounds: { ...p.box },
      }),
      ...(occupied ? [ownedSpawn('trade-cart', 2, 9, 33)] : []),
    ],
  };
  const start = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', { scenario });
  const [id] = start.world.query('unit', 'wanderBounds');
  const snapshot = start.saveGame();
  const map = worldStateOf(snapshot)['aoe2.visibility'] as VisibilityMapState;
  const cells = map.players.find(([owner]) => owner === 2)![1];
  cells.explored = Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, (_, i) => i);
  const game = createSimulationBridge(seed, { ...fast, savedGame: snapshot });
  Object.assign(game.world.getComponent(id, 'unitTransform')!, { fineX: p.fineX, fineY: p.fineY });
  return { game, id };
}

describe('patrol when no discovery remains', () => {
  it.each(pockets)('leaves a $name without a stream of new orders', p => {
    const { game, id } = patrol(p);
    let furthest = 0;
    const orders: number[] = [];
    for (let tick = 0; tick < 750; tick++) {
      expect(game.step(100).ticks).toBe(1);
      const at = game.world.getComponent<Position>(id, 'position')!;
      furthest = Math.max(furthest, Math.abs(p.x - at.x) + Math.abs(p.y - at.y));
      if (game.pendingCommands.some(c => c.type === 'unit.move' && c.data.unitId === id)) orders.push(tick);
    }
    expect(furthest).toBeGreaterThan(4);
    // The scout can now bounce clear of the home strip on its own.
    // The other two pockets still require a planned route beyond the box.
    if (p.name === 'home strip') expect(orders).toHaveLength(0);
    else expect(orders.length).toBeGreaterThan(0);
    expect(orders.length).toBeLessThanOrEqual(3);
  });

  it('does not send a scout through a friendly unit holding the only exit', () => {
    const { game, id } = patrol(pockets[0], true);
    for (let tick = 0; tick < 750; tick++) {
      expect(game.step(100).ticks).toBe(1);
      expect(game.pendingCommands.some(c => c.type === 'unit.move' && c.data.unitId === id)).toBe(false);
    }
    const cart = game.getEconomyState().units.find(u => u.unitType === 'trade-cart')!;
    expect(cart).toMatchObject({ x: 9, y: 33 });
  });

  it('leaves open ground to the ordinary patrol and avoids known threats covering the exit', () => {
    const grid = { width: MAP_WIDTH, height: MAP_HEIGHT };
    const start = pockets[0];
    expect(scoutPatrolLeg(grid, { x: 24, y: 15 }, 6, start.box, () => true, () => false)).toBeNull();
    const path = (x: number, y: number) => (x === 9 && y >= 31) || y >= 34;
    expect(scoutPatrolLeg(grid, start, 6, start.box, path, () => false)).not.toBeNull();
    expect(scoutPatrolLeg(grid, start, 6, start.box, path, (x, y) => x === 9 && y === 33)).toBeNull();
  });

  it('gives discovery priority even on the decision that would resume the patrol', () => {
    const { game, id } = patrol(pockets[0]);
    const target = (b: typeof game) => {
      for (const c of b.pendingCommands) {
        if (c.type === 'unit.move' && c.data.unitId === id) return c.data.target as Position;
      }
      return undefined;
    };
    game.step(30000);
    const checkpoint = game.saveGame();
    let elapsed = 0;
    while (!target(game) && elapsed < 350) {
      game.step(100);
      elapsed++;
    }
    expect(target(game)!.x).toBeGreaterThan(9);
    const before = createSimulationBridge(seed, { ...fast, savedGame: checkpoint });
    before.step((elapsed - 1) * 100);
    const savedGame = before.saveGame();
    const map = worldStateOf(savedGame)['aoe2.visibility'] as VisibilityMapState;
    const cells = map.players.find(([owner]) => owner === 2)![1];
    // A gap seven cells west is outside current sight but easy to reveal.
    cells.explored = cells.explored.filter(i => i % MAP_WIDTH > 2 || i < 31 * MAP_WIDTH);
    const fresh = createSimulationBridge(seed, { ...fast, savedGame });
    fresh.step(100);
    expect(target(fresh)!.x).toBeLessThan(9);
  });

  it('keeps the same route after loading and leaves previous recordings alone', () => {
    const { game, id } = patrol(pockets[0]);
    game.step(30000);
    const savedGame = game.saveGame();
    const loaded = createSimulationBridge(seed, { ...fast, savedGame });
    const old = createReplayWorldOnly(savedGame.worldSnapshot, { legacyMatchRules: true });
    const route = (b: typeof game) => {
      const orders = [];
      for (let tick = 0; tick < 350; tick++) {
        expect(b.step(100).ticks).toBe(1);
        for (const c of b.pendingCommands) {
          if (c.type === 'unit.move' && c.data.unitId === id) orders.push({ tick, target: c.data.target });
        }
      }
      return { orders, end: b.world.getComponent(id, 'position') };
    };
    const actual = route(game);
    expect(actual.orders.length).toBeGreaterThan(0);
    expect(route(loaded)).toEqual(actual);
    for (let tick = 0; tick < 350; tick++) {
      old.step();
      expect(getReplayWorldContext(old)!.pendingCommands.some(c => c.type === 'unit.move' && c.data.unitId === id)).toBe(false);
    }
  });
});
