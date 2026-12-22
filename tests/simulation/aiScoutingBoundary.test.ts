import type { Position, VisibilityMapState } from 'civ-engine';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { scoutPatrolLeg, scoutPatrolReturn } from '../../src/game/simulation/bridge/systems/aiScoutRoute';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../../src/game/simulation/replay/replayWorldContext';
import { worldStateOf } from './saveBlobTestUtils';

const grid = { width: MAP_WIDTH, height: MAP_HEIGHT };
const radius = 6;
const clear = () => false;

// Granary, ticks 6000 and 18000. A # stands for a tree, building or
// water cell. Both riders were at full health and discovery had stopped.
const west = {
  name: 'west bank', at: { x: 0, y: 15 }, fineX: 1, fineY: 63, dx: -1,
  box: { minX: 0, maxX: 18, minY: 0, maxY: 16 }, left: 0, top: 12,
  rows: [
    '########', '.#######', '...#####', '...##.##', '..####..',
    '....####', '...#####', '......##', '......##', '.#....##',
  ],
};
const east = {
  name: 'east workshops', at: { x: 57, y: 31 }, fineX: 228, fineY: 127, dx: 1,
  box: { minX: 38, maxX: 58, minY: 16, maxY: 32 }, left: 50, top: 24,
  rows: [
    '####.....#', '####.#..##', '##...#.###', '##.###....',
    '....#####.', '.########.', '.########.', '######....',
    '######...#', '.#####...#', '.#.....#..', '...#......',
  ],
};

type Pocket = typeof west;
const blocked = (p: Pocket, x: number, y: number) => p.rows[y - p.top]?.[x - p.left] === '#';
const workers = [[56, 31], [56, 27], [59, 27], [59, 28], [59, 29]];
function patrol(p: Pocket, occupied: (x: number, y: number) => boolean = clear) {
  return scoutPatrolLeg(grid, p.at, radius, p.box,
    (x, y) => (x - p.at.x) ** 2 + (y - p.at.y) ** 2 <= radius ** 2
      && !blocked(p, x, y) && !occupied(x, y), clear);
}

function start(p: Pocket) {
  const seed = 'granary-patrol';
  const terrain = createGrassFixtureTerrain();
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (blocked(p, x, y)) terrain[y][x] = createTerrainCell(x, y, 'forest');
    }
  }
  const town = p === west ? { x: 8, y: 8 } : { x: 41, y: 20 };
  const scenario: PrototypeScenario = {
    seed, ...grid, terrain,
    starts: [{ owner: 1, townCenter: { x: 31, y: 3 }, disableAi: true }, { owner: 2, townCenter: town }],
    spawns: [
      ownedSpawn('town-center', 1, 31, 3, { vision: 7 }),
      ownedSpawn('town-center', 2, town.x, town.y, { vision: 7 }),
      // Stationary carts stand in for villagers using the east lane.
      ...(p === east ? workers.map(([x, y]) => ownedSpawn('trade-cart', 2, x, y)) : []),
      ownedSpawn('scout', 2, p.at.x, p.at.y, {
        vision: radius, velocity: { dx: p.dx, dy: 1 }, wanderBounds: { ...p.box },
      }),
    ],
  };
  const initial = createWorld(seed, new LayeredVisibilityMap(grid.width, grid.height), undefined, 'live', { scenario });
  const [id] = initial.world.query('unit', 'wanderBounds');
  const savedGame = initial.saveGame();
  const visibility = worldStateOf(savedGame)['aoe2.visibility'] as VisibilityMapState;
  visibility.players.find(([owner]) => owner === 2)![1].explored =
    Array.from({ length: grid.width * grid.height }, (_, i) => i);
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  Object.assign(game.world.getComponent(id, 'unitTransform')!, { fineX: p.fineX, fineY: p.fineY });
  return { game, id };
}

describe('scout patrols around clipped corners', () => {
  it('leaves the west bank through the only visible opening south of the box', () => {
    const next = patrol(west);
    expect(next).not.toBeNull();
    expect(next!.y).toBeGreaterThan(17);
    expect(next!.x).toBeGreaterThan(0);
  });

  it('passes the workshops on the south side when villagers occupy the east lane', () => {
    const next = patrol(east, (x, y) => workers.some(([u, v]) => u === x && v === y));
    expect(next).not.toBeNull();
    expect(next!.x).toBeLessThan(56);
    expect(next!.y).toBeGreaterThan(32);
  });

  it('uses the north exit before construction instead of returning to the same corner post', () => {
    const rows = [...east.rows];
    rows.splice(4, 3, '....##....', '.#####....', '.#####....');
    const next = patrol({ ...east, at: { x: 56, y: 31 }, rows });
    expect(next).toEqual({ x: 56, y: 25 });
  });

  it('takes a shorter useful leg when sight ends before a full walk', () => {
    const passage = (x: number, y: number) => x === 0 && y >= 15 && y <= 17
      || y === 17 && x <= 2;
    expect(scoutPatrolLeg(grid, west.at, radius, west.box, passage, clear)).toEqual({ x: 2, y: 17 });
    const danger = (x: number, y: number) => x === 0 && y === 17;
    expect(scoutPatrolLeg(grid, west.at, radius, west.box, passage, danger)).toBeNull();
    expect(scoutPatrolLeg(grid, west.at, radius, west.box,
      (x, y) => passage(x, y) && !danger(x, y), clear)).toBeNull();
  });

  it('avoids any short leg whose equally short route could cross a known threat', () => {
    const passage = (x: number, y: number) => x <= 2 && y >= 15 && y <= 17;
    const danger = (x: number, y: number) => x === 1 && y === 15;
    // South then east is safe. The mover could also step east first.
    expect(scoutPatrolLeg(grid, west.at, radius, west.box, passage, danger)).toBeNull();
  });

  it('does not step outside for a shorter walk when the patrol has room inside', () => {
    const next = scoutPatrolLeg(grid, west.at, radius, west.box, () => true, clear);
    expect(next === null || next.y <= west.box.maxY).toBe(true);
  });

  it('leaves a clear approach to ordinary patrol and checks only visible occupants on a detour', () => {
    const at = { x: 52, y: 34 };
    const visible = (x: number, y: number) => (x - at.x) ** 2 + (y - at.y) ** 2 <= radius ** 2;
    const open = () => true;
    const route = (available: typeof visible, known: typeof visible) =>
      scoutPatrolReturn(grid, at, radius, east.box, available, known, clear);
    expect(route(open, open)).toBeNull();
    const ground = (x: number, y: number) => !blocked(east, x, y);
    const leg = route((x, y) => {
      if (!visible(x, y)) throw new Error('occupant behind fog');
      return ground(x, y);
    }, ground);
    expect(leg).not.toBeNull();
    expect(visible(leg!.x, leg!.y)).toBe(true);
    expect(leg!.x).toBeLessThan(at.x);
    expect(route(clear, ground)).toBeNull();
  });

  it('can finish a return that takes two full legs away from the box first', () => {
    const box = { minX: 0, maxX: 20, minY: 0, maxY: 9 };
    const open = (x: number, y: number) => y < 9 || y > 21
      || (x !== 9 && x !== 11 && (x !== 10 || y > 9));
    const route = (y: number) => scoutPatrolReturn(grid, { x: 10, y }, radius, box, open, open, clear);
    expect(route(10)).toEqual({ x: 10, y: 16 });
    expect(route(16)).toEqual({ x: 10, y: 22 });
    expect(route(22)).toEqual({ x: 12, y: 18 });
  });

  it('backs out of a distant pocket without searching across an unexplored barrier', () => {
    const at = { x: 11, y: 19 };
    const box = { minX: 38, maxX: 58, minY: 16, maxY: 32 };
    const open = (x: number, y: number) => (x !== 11 || Math.abs(y - 19) > 1) && (x !== 12 || y !== 19);
    const walk = (known: typeof open, unsafe: typeof open = clear) =>
      scoutPatrolReturn(grid, at, radius, box, open, known, unsafe);
    expect(walk(open)).toEqual({ x: 13, y: 21 });
    expect(walk(open, x => x === 10)).toBeNull();
    expect(walk(x => x < 20)).toBeNull();
  });

  it('resumes a detour from the ordinary move in a save and leaves older recordings alone', () => {
    const { game, id } = start(west);
    let crossed = false;
    for (let t = 0; t < 650; t++) {
      game.step(100);
      if (game.world.getComponent<Position>(id, 'position')!.y > west.box.maxY) {
        crossed = true;
        break;
      }
    }
    expect(crossed).toBe(true);
    const savedGame = game.saveGame();
    const loaded = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    const old = createReplayWorldOnly(savedGame.worldSnapshot, { legacyMatchRules: true });
    const trace = (bridge: typeof game) => {
      const orders = [];
      for (let t = 0; t < 300; t++) {
        bridge.step(100);
        for (const cmd of bridge.pendingCommands) {
          if (cmd.type === 'unit.move' && cmd.data.unitId === id) orders.push({ t, target: cmd.data.target });
        }
      }
      return { orders, at: bridge.world.getComponent(id, 'position') };
    };
    const uninterrupted = trace(game);
    expect(uninterrupted.orders.length).toBeGreaterThan(0);
    expect(trace(loaded)).toEqual(uninterrupted);
    for (let t = 0; t < 300; t++) {
      old.step();
      expect(getReplayWorldContext(old)!.pendingCommands.some(c => c.type === 'unit.move' && c.data.unitId === id))
        .toBe(false);
    }
  });

  it.each([west, east])('breaks the $name orbit without issuing a stream of moves', p => {
    const { game, id } = start(p);
    const orders: Position[] = [];
    const visited = new Set<string>();
    let excursion = false, rejoined = false;
    let furthest = 0;
    for (let tick = 0; tick < 1500; tick++) {
      expect(game.step(100).ticks).toBe(1);
      const at = game.world.getComponent<Position>(id, 'position')!;
      visited.add(`${at.x},${at.y}`);
      if (at.y > p.box.maxY) excursion = true;
      if (excursion && at.y <= p.box.maxY && Math.abs(p.at.x - at.x) > radius) rejoined = true;
      furthest = Math.max(furthest, Math.abs(p.at.x - at.x) + Math.abs(p.at.y - at.y));
      for (const cmd of game.pendingCommands) {
        if (cmd.type === 'unit.move' && cmd.data.unitId === id) orders.push(cmd.data.target as Position);
      }
    }
    expect(furthest).toBeGreaterThan(5);
    expect(rejoined).toBe(true);
    expect(visited.size).toBeGreaterThan(50);
    expect(orders.length).toBeLessThanOrEqual(4);
    expect(orders.slice(1).some((p, i) => orders[i].x === p.x && orders[i].y === p.y)).toBe(false);
  });
});
