import type { Position, VisibilityMapState } from 'civ-engine';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { headingEscapes } from '../../src/game/simulation/bridge/systems/scoutMovementSystem';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import type { UnitTransformComponent } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

const seed = 'scout-river-corner';
const start = { x: 18, y: 19 };
const island = { x: 17, y: 18 };
const water = [[16, 17], [17, 17], [18, 17], [16, 18], [18, 18], [16, 19], [17, 19]];

// At this fine-grid phase the next step changes both cell coordinates.
// The old patrol reached (17,18) across water from (18,19) in one step.
function scout({ blocked = water, origin = start, sign = -1, explore = false, walls = [] as number[][] } = {}) {
  const terrain = createGrassFixtureTerrain();
  for (const [x, y] of blocked) terrain[y][x] = createTerrainCell(x, y, 'water');
  const box = origin.y > 16
    ? { minX: 0, maxX: 18, minY: 0, maxY: 16 }
    : { minX: 0, maxX: MAP_WIDTH - 1, minY: 0, maxY: MAP_HEIGHT - 1 };
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 45, y: 26 }, disableAi: true },
      { owner: 2, townCenter: { x: 8, y: 8 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 45, 26, { vision: 7 }),
      ownedSpawn('town-center', 2, 8, 8, { vision: 7 }),
      ...walls.map(([x, y]) => ownedSpawn('stone-wall', 1, x, y)),
      ownedSpawn('scout', 2, origin.x, origin.y, {
        vision: 6, velocity: { dx: sign, dy: sign }, wanderBounds: box,
      }),
    ],
  };
  const initial = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', { scenario });
  const [id] = initial.world.query('unit', 'wanderBounds');
  const savedGame = initial.saveGame();
  const map = worldStateOf(savedGame)['aoe2.visibility'] as VisibilityMapState;
  map.players.find(([owner]) => owner === 2)![1].explored = Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, (_, i) => i);
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read', disableAiAttacks: !explore });
  const fine = () => game.world.getComponent<UnitTransformComponent>(id, 'unitTransform')!;
  const position = () => game.world.getComponent<Position>(id, 'position')!;
  const offset = sign === -1 ? 0 : 3;
  Object.assign(fine(), { fineX: origin.x * 4 + offset, fineY: origin.y * 4 + offset });
  return { game, id, fine, position };
}

describe('diagonal scout patrol steps', () => {
  it('probes a full movement interval from the middle of a cell', () => {
    const probe = {
      fineX: 73, fineY: 77, position: start, stepUnits: 1,
      bounds: { minX: 0, minY: 0, maxX: 22, maxY: 25 },
    };
    expect(headingEscapes(probe, { dx: 1, dy: 1 }, () => true)).toBe(true);
  });

  it('never slips between blocked sides onto an isolated bank', () => {
    const { game, position, fine } = scout();
    expect(fine()).toMatchObject({ fineX: 72, fineY: 76 });
    for (let t = 0; t < 90; t++) {
      expect(game.step(100).ticks).toBe(1);
      expect(position()).not.toEqual(island);
    }
  });

  it.each(['open', 'north only', 'west only'])('keeps a legal diagonal with the corner %s', route => {
    const blocked = route === 'open' ? [] : route === 'north only' ? [[17, 19]] : [[18, 18]];
    const { game, position, fine } = scout({ blocked });
    game.step(100);
    expect(position()).toEqual(island);
    expect(fine()).toMatchObject({ fineX: 71, fineY: 75 });
  });

  it.each([-1, 1])('reflects at the map edge before evaluating a diagonal (sign %i)', sign => {
    const origin = sign < 0 ? { x: 0, y: 0 } : { x: MAP_WIDTH - 1, y: MAP_HEIGHT - 1 };
    const blocked = [[origin.x, origin.y - sign], [origin.x - sign, origin.y]];
    const { game, position } = scout({ origin, blocked, sign });
    for (let t = 0; t < 30; t++) {
      expect(game.step(100).ticks).toBe(1);
      expect(position()).toEqual(origin);
    }
  });

  it('retains the recorded diagonal for older match rules', () => {
    const { game, id } = scout();
    const replay = createReplayWorldOnly(game.saveGame().worldSnapshot, { legacyMatchRules: true });
    replay.step();
    expect(replay.getComponent(id, 'position')).toEqual(island);
  });

  it('takes a dry detour to its patrol when the direct return is blocked', () => {
    const { game, position } = scout({ explore: true });
    let detour = false;
    let rejoined = false;
    for (let t = 0; t < 160; t++) {
      expect(game.step(100).ticks).toBe(1);
      const p = position();
      expect(p).not.toEqual(island);
      expect(water).not.toContainEqual([p.x, p.y]);
      if (p.x > 18) detour = true;
      if (p.x <= 18 && p.y <= 16) { rejoined = true; break; }
    }
    expect({ detour, rejoined }).toEqual({ detour: true, rejoined: true });
  });

  it('stays put on a sealed plot until a real passage opens, then follows a move order', () => {
    const { game, id, position } = scout({
      origin: island, sign: 1, blocked: water.slice(0, -1), walls: [[17, 19]],
    });
    game.step(6000);
    expect(position()).toEqual(island);
    const wall = game.getEconomyState().buildings.find(b => b.buildingType === 'stone-wall')!;
    expect(game.selectEntityById(wall.id)).toBe(true);
    expect(game.deleteSelectedEntity()).toBe(true);
    game.step(100);
    const target = { x: 17, y: 21 };
    expect(game.world.submitWithResult('unit.move', { unitId: id, target }).accepted).toBe(true);
    let reached = false;
    for (let t = 0; t < 90; t++) {
      game.step(100);
      if (position().x === target.x && position().y === target.y) { reached = true; break; }
    }
    expect(reached).toBe(true);
  });
});
