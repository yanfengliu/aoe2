// Each map uses §5.4's own terrain and opening on the common size ladder.
// Arabia shares the default generator. Arena and Black Forest have their
// own scripts for the ring walls and paths through the forest.

import type { Position } from 'civ-engine';

import type { PlayerStartSpec, PrototypeScenario } from '../prototypeScenario';
import {
  applyForestPatch,
  applyResourcePatch,
  applyStandardPlayerOpening,
  createPlayerStarts,
} from './applyStandardPlayerOpening';
import {
  openingCorner,
  STARTING_BERRIES,
  FOREST_PATCHES,
  STARTING_BOARS,
  STARTING_GOLD,
  STARTING_STONE,
  STARTING_VILLAGERS,
} from './startingOffsets';
import { standardMapSize, type MapSize } from './constants';
import { createSpawnList } from './spawnList';
import { paintEnclosedWoodline, paintWoodlines, seedForestTrees } from './seedForestTrees';
import {
  AUTHORITATIVE_BUILDING_FOOTPRINTS,
  getBuildingFootprint,
} from '../../content/buildingFootprints';
import {
  createBaseTerrain,
  createTerrainCell,
  paintDisc,
  projectOffset,
  type TerrainCellSpec,
} from './sharedTerrainHelpers';

function grassWorld(size: MapSize): TerrainCellSpec[][] {
  return Array.from({ length: size.height }, (_, y) =>
    Array.from({ length: size.width }, (_, x) => createTerrainCell(x, y, 'grass')));
}

/** Coastal: the standard interior with a SEA along the whole southern edge —
 *  shore fish to work, Docks worth building, and a land route between every
 *  start, so the AI plays it exactly like the open map. */
export function createCoastalMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain = createBaseTerrain(seed, size);
  const SEA_FROM_Y = size.height - 6;
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      if (y >= SEA_FROM_Y) {
        terrain[y]![x] = createTerrainCell(x, y, 'water');
      } else if (terrain[y]![x]!.kind === 'water') {
        // The interior stays dry: one coast, not lakes — that is the script's
        // whole identity.
        terrain[y]![x] = createTerrainCell(x, y, 'grass');
      }
    }
  }
  const starts = createPlayerStarts(playerCount);
  if (starts.length > 2) {
    // Keep the entire southern opening dry. The south-facing corner of
    // the Town Center sits three rows down, and a boar five rows beyond.
    const lowestRow = SEA_FROM_Y - getBuildingFootprint('town-center').height - 5;
    for (const { townCenter } of starts) townCenter.y = Math.min(townCenter.y, lowestRow);
  }
  const spawns = createSpawnList();
  applyStandardPlayerOpening(terrain, starts, spawns, seed);
  seedForestTrees(terrain, spawns, size);
  return { seed, width: size.width, height: size.height, terrain, starts, spawns: spawns.toArray() };
}

/** Fortress: every player opens behind their own stone walls with a Castle
 *  already standing — AoE2's script starts the siege phase early. The wall
 *  square sits at 11 cells, outside every mine and berry patch; a TREE on the
 *  wall line is felled (walls win over decoration), while any rarer collision
 *  leaves that one cell open rather than eating a resource. */
export function createFortressMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain = grassWorld(size);
  const HALF = 11;
  const starts = createPlayerStarts(playerCount, HALF);
  const spawns = createSpawnList();
  applyStandardPlayerOpening(terrain, starts, spawns, seed);

  // A woodline inside each square, before the wall goes up, for the same
  // reason Arena has one: a walled start with no wood cannot build a house or
  // advance an age, so its player has to leave the wall in the first minutes.
  // See `paintEnclosedWoodline`. The radius is the INSCRIBED circle of the
  // square rather than its half-width, so the patch stays clear of the corners
  // where the wall is nearest in the diagonal.
  const claimed = new Set<string>();
  const impassable = new Set<string>();
  const IMPASSABLE_KINDS = new Set(['tree', 'gold-mine', 'stone-mine', 'stone-wall']);
  for (const spawn of spawns.toArray()) {
    claimed.add(`${spawn.x},${spawn.y}`);
    const isBuilding = spawn.kind in AUTHORITATIVE_BUILDING_FOOTPRINTS;
    if (isBuilding || IMPASSABLE_KINDS.has(spawn.kind)) impassable.add(`${spawn.x},${spawn.y}`);
    if (!isBuilding) continue;
    const footprint = getBuildingFootprint(
      spawn.kind as keyof typeof AUTHORITATIVE_BUILDING_FOOTPRINTS,
    );
    for (let dy = 0; dy < footprint.height; dy += 1) {
      for (let dx = 0; dx < footprint.width; dx += 1) {
        claimed.add(`${spawn.x + dx},${spawn.y + dy}`);
        impassable.add(`${spawn.x + dx},${spawn.y + dy}`);
      }
    }
  }
  for (const start of starts) {
    const painted = paintEnclosedWoodline(
      terrain,
      start.townCenter,
      size,
      { radius: HALF, target: 18 },
      claimed,
      impassable,
    );
    if (painted < 12) {
      throw new Error(
        `Fortress: only ${String(painted)} cells of woodline fit inside the square at `
        + `(${String(start.townCenter.x)},${String(start.townCenter.y)}), and a walled start `
        + 'needs at least 12. A base with no wood cannot build a house or advance an age.',
      );
    }
  }
  seedForestTrees(terrain, spawns, size);

  for (const start of starts) {
    const { townCenter } = start;
    const towardCenterX = townCenter.x < size.width / 2 ? 1 : -1;
    const wallCells: Position[] = [];
    for (let dx = -HALF; dx <= HALF; dx += 1) {
      for (const dy of [-HALF, HALF]) wallCells.push({ x: dx, y: dy });
    }
    for (let dy = -HALF + 1; dy <= HALF - 1; dy += 1) {
      for (const dx of [-HALF, HALF]) wallCells.push({ x: dx, y: dy });
    }
    for (const cell of wallCells) {
      const x = townCenter.x + cell.x;
      const y = townCenter.y + cell.y;
      if (x < 1 || y < 1 || x >= size.width - 1 || y >= size.height - 1) continue;
      // The gate: three cells centred on the face toward the map's middle.
      if (cell.x === towardCenterX * HALF && Math.abs(cell.y) <= 1) continue;
      const standing = spawns.toArray().find((spawn) => spawn.x === x && spawn.y === y);
      if (standing && standing.kind === 'tree') {
        spawns.removeSpawnAt(x, y);
      } else if (standing) {
        continue;
      }
      terrain[y]![x] = createTerrainCell(x, y, 'grass');
      spawns.addBuildingSpawn({ kind: 'stone-wall', x, y, owner: start.owner, baseOwner: start.owner });
    }
    // The Castle: the first candidate whose 4x4 footprint touches nothing.
    const candidates: Position[] = [
      { x: towardCenterX * 4, y: -7 }, { x: towardCenterX * 5, y: 5 },
      { x: -towardCenterX * 7, y: -3 }, { x: towardCenterX * 2, y: 6 },
    ];
    const taken = new Set(spawns.toArray().map((spawn) => `${spawn.x},${spawn.y}`));
    for (const offset of candidates) {
      const anchor = { x: townCenter.x + offset.x, y: townCenter.y + offset.y };
      let free = true;
      for (let dy = 0; dy < 4 && free; dy += 1) {
        for (let dx = 0; dx < 4 && free; dx += 1) {
          if (taken.has(`${anchor.x + dx},${anchor.y + dy}`)) free = false;
        }
      }
      if (!free) continue;
      spawns.addBuildingSpawn({
        kind: 'castle', x: anchor.x, y: anchor.y, owner: start.owner, baseOwner: start.owner,
        // Its sight comes from the table (structures.csv), like every building's.
      });
      break;
    }
  }
  paintWoodlines(terrain, starts, size, seed);
  seedForestTrees(terrain, spawns, size);
  return { seed, width: size.width, height: size.height, terrain, starts, spawns: spawns.toArray() };
}

/** Gold Rush: a rich shared goldfield in the middle of an open plain — the
 *  map IS the fight over it. Each start still has its own small patch. */
export function createGoldRushMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain = grassWorld(size);
  const starts = createPlayerStarts(playerCount);
  const spawns = createSpawnList();
  applyStandardPlayerOpening(terrain, starts, spawns, seed);

  if (starts.length > 2) {
    // On a wider plain the scattered outer woods may all be out of
    // range of a home Lumber Camp. Give every opening a small woodline.
    for (const start of starts) {
      applyForestPatch(terrain, openingCorner(start.townCenter, size), FOREST_PATCHES[0]!, start.owner, spawns);
    }
  }
  const centre = { x: Math.floor(size.width / 2), y: Math.floor(size.height / 2) };
  const OFFSETS: ReadonlyArray<[number, number]> = [
    [0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [-1, -1], [2, 1], [1, 2],
  ];
  for (const [dx, dy] of OFFSETS) {
    spawns.addResourceSpawn({
      kind: 'gold-mine',
      x: centre.x + dx,
      y: centre.y + dy,
      owner: null,
      baseOwner: null,
      // Twice a home patch node: the centre is worth marching for.
      amount: 1600,
    });
  }
  paintWoodlines(terrain, starts, size, seed);
  if (starts.length > 2) paintDisc(terrain, centre, 3, 'grass');
  seedForestTrees(terrain, spawns, size);
  return { seed, width: size.width, height: size.height, terrain, starts, spawns: spawns.toArray() };
}

/** Nomad: every player opens as three villagers on open ground — no Town
 *  Center, no scout — with their resource patches scattered around the start
 *  point exactly as the standard opening lays them (the TC-relative offsets
 *  become start-point-relative). The first Town Center may be built in ANY
 *  age (`nomadStart` — buildOptions + matchSettings), and the AI opens
 *  lumber-camp-first to bank the 275 wood. Sheep are deliberately absent:
 *  with no starting TC they would stand unclaimed on open ground. */
export function createNomadMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain = createBaseTerrain(seed, size);
  const starts = createPlayerStarts(playerCount);
  const spawns = createSpawnList();
  for (const start of starts) {
    const origin = openingCorner(start.townCenter, size);
    // Clear the mine ring on larger worlds, as on the procedural map.
    // The villagers start here with no buildings to open a route later.
    paintDisc(terrain, origin, starts.length === 2 ? 4 : 7, 'grass');
    applyResourcePatch(terrain, origin, STARTING_BOARS, 'boar', 340, start.owner, spawns);
    applyResourcePatch(terrain, origin, STARTING_BERRIES, 'berry-bush', 125, start.owner, spawns);
    applyResourcePatch(terrain, origin, STARTING_GOLD, 'gold-mine', 800, start.owner, spawns);
    applyResourcePatch(terrain, origin, STARTING_STONE, 'stone-mine', 350, start.owner, spawns);
    for (const patch of FOREST_PATCHES) {
      applyForestPatch(terrain, origin, patch, start.owner, spawns);
    }
    for (const offset of STARTING_VILLAGERS) {
      const position = starts.length === 2
        ? { x: start.townCenter.x + offset.x, y: start.townCenter.y + offset.y }
        : projectOffset(origin, offset, size);
      spawns.addUnitSpawn({
        kind: 'villager',
        ...position,
        owner: start.owner,
        baseOwner: start.owner,
        vision: { playerId: start.owner, radius: 4 },
        requiresSafeSpawn: true,
      });
    }
  }
  if (starts.length > 2) seedForestTrees(terrain, spawns, size);
  return {
    seed,
    width: size.width,
    height: size.height,
    terrain,
    starts,
    spawns: spawns.toArray(),
    nomadStart: true,
  };
}

/** Islands: two land masses split by open sea — the map the AI could not play
 *  until it learned to ferry (aiFerryPhase, v0.3.95). Each island carries the
 *  full standard opening plus its forest; shore fish line the channel so
 *  Docks are worth building early. */
export function createIslandsMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain: TerrainCellSpec[][] = Array.from({ length: size.height }, (_, y) =>
    Array.from({ length: size.width }, (_, x) => createTerrainCell(x, y, 'water')));
  const middle = Math.floor(size.width / 2);
  const WEST = { minX: 2, maxX: middle - 6 };
  const EAST = { minX: middle + 5, maxX: size.width - 3 };
  for (let y = 2; y < size.height - 2; y += 1) {
    for (let x = WEST.minX; x <= WEST.maxX; x += 1) {
      terrain[y]![x] = createTerrainCell(x, y, 'grass');
    }
    for (let x = EAST.minX; x <= EAST.maxX; x += 1) {
      terrain[y]![x] = createTerrainCell(x, y, 'grass');
    }
  }
  const starts = createPlayerStarts(playerCount);
  const spawns = createSpawnList();
  if (starts.length === 2) {
    starts[0]!.townCenter = { x: 12, y: Math.floor(size.height / 2) };
    starts[1]!.townCenter = { x: size.width - 13, y: Math.floor(size.height / 2) };
  } else {
    // Match setup's owner order for Two sides. Each island holds one
    // side, with the extra seat on the western island in odd games.
    const split = Math.ceil(starts.length / 2);
    seatIsland(starts.slice(0, split), WEST, terrain, size);
    seatIsland(starts.slice(split), EAST, terrain, size);
  }
  applyStandardPlayerOpening(terrain, starts, spawns, seed);
  for (const start of starts) {
    const origin = openingCorner(start.townCenter, size);
    for (const patch of FOREST_PATCHES) {
      applyForestPatch(terrain, origin, patch, start.owner, spawns);
    }
  }
  if (starts.length > 2) seedForestTrees(terrain, spawns, size);
  return { seed, width: size.width, height: size.height, terrain, starts, spawns: spawns.toArray() };
}

/** Give each island one to four homes, clear of both the channel and the rim. */
function seatIsland(
  starts: PlayerStartSpec[],
  { minX, maxX }: { minX: number; maxX: number },
  terrain: TerrainCellSpec[][],
  size: MapSize,
): void {
  const footprint = getBuildingFootprint('town-center');
  // A single home sits in the middle. A pair goes to opposite ends
  // with seven tiles for the six-tile resource patches and a path.
  function anchor(min: number, max: number, span: number, count: number, index: number): number {
    if (count === 1) return Math.round((min + max + 1 - span) / 2);
    return index === 0 ? min + 7 : max + 1 - span - 7;
  }

  const rows = Math.min(starts.length, 2);
  const firstRow = Math.ceil(starts.length / rows);
  for (const [index, start] of starts.entries()) {
    const row = index < firstRow ? 0 : 1;
    const columns = row === 0 ? firstRow : starts.length - firstRow;
    const column = index - row * firstRow;
    start.townCenter = {
      x: anchor(minX, maxX, footprint.width, columns, column),
      y: anchor(2, size.height - 3, footprint.height, rows, row),
    };

    // An opening's three small patches can be gone before a Dock is
    // affordable. Put one reserve grove inland per seat, leaving a path
    // between the six-tile starting patches and the nearest new tree.
    // On the shortest islands the two rows share that inland strip.
    // Stagger their groves to keep both harvestable, with room between.
    const origin = openingCorner(start.townCenter, size);
    const side = minX < size.width / 2 ? 1 : -1;
    const inward = row === 0 ? 1 : -1;
    const center = columns === 1 ? Math.floor((minX + maxX) / 2) : origin.x + side;
    const stagger = starts.length === 2 ? 6 * inward * side : 0;
    paintDisc(terrain, { x: center + stagger, y: origin.y + inward * 12 }, 4, 'forest');
  }
}
