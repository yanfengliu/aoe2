import type { Position } from 'civ-engine';

import type { PrototypeScenario } from '../prototypeScenario';
import {
  applyStandardPlayerOpening,
  createPlayerStarts,
} from './applyStandardPlayerOpening';
import { standardMapSize } from './constants';
import { openingCorner } from './startingOffsets';
import {
  createTerrainCell,
  paintDisc,
  seedToNumber,
  type TerrainCellSpec,
} from './sharedTerrainHelpers';
import { createSpawnList } from './spawnList';
import { seedForestTrees } from './seedForestTrees';

// Slice 11: Black Forest-style map. Dense forest covers the map with
// carved-out pockets for each player start and a winding corridor
// between them. Deterministic on the seed so tests and fixtures agree.
// The standard resource patches near each Town Center are preserved so
// the opening 2-3 minutes of play feel like Arabia — the differentiator
// is the wall of trees across the rest of the map.
export function createBlackForestMap(seed: string, playerCount = 2): PrototypeScenario {
  const size = standardMapSize(playerCount);
  const terrain: TerrainCellSpec[][] = Array.from({ length: size.height }, (_, y) =>
    Array.from({ length: size.width }, (_, x) => createTerrainCell(x, y, 'forest')),
  );

  const starts = createPlayerStarts(playerCount);
  const spawns = createSpawnList();

  // Carve out a base pocket (grass) around each start so the Town Center,
  // villagers, and resource offsets all have valid terrain. Iter-2 H2-3:
  // the prior radius of 6 cleared starting villager / sheep / berry
  // offsets but missed STARTING_STONE (1, 6) at distance ≈ 6.08,
  // STARTING_GOLD (6, 0) at distance 6, and STARTING_BOARS (4, -5) at
  // distance ≈ 6.40. Those cells stayed forest and got a tree spawn in
  // the seeding pass below; applyStandardPlayerOpening then silently
  // dropped the standard resource spawn at first-write-wins time. A
  // radius of 7 covers every starting offset without changing the
  // dense-forest character of the map.
  const POCKET_RADIUS = 7;
  const pockets = starts.map((start) => openingCorner(start.townCenter, size));
  for (const pocket of pockets) paintDisc(terrain, pocket, POCKET_RADIUS, 'grass');

  // Keep the original 28-step winding path in a duel. Larger maps
  // connect each clearing to a shared junction, sampling every tile of
  // the longest axis so the wiggle can never leave a gap in a path.
  const rng = createBlackForestWiggleRng(seed);
  function carve(from: Position, to: Position, steps: number): void {
    const dx = (to.x - from.x) / steps;
    const dy = (to.y - from.y) / steps;
    for (let step = 0; step <= steps; step += 1) {
      const baseX = Math.round(from.x + dx * step);
      const baseY = Math.round(from.y + dy * step);
      const wiggle = Math.floor(rng() * 3) - 1;
      paintDisc(terrain, { x: baseX, y: baseY + wiggle }, 2, 'grass');
    }
  }
  if (pockets.length === 2) {
    carve(pockets[0]!, pockets[1]!, 28);
  } else {
    const center = { x: Math.floor(size.width / 2), y: Math.floor(size.height / 2) };
    for (const from of pockets) {
      carve(from, center, Math.max(Math.abs(center.x - from.x), Math.abs(center.y - from.y)));
    }
  }

  // Preserve the original spawn order, trees first in row-major order.
  seedForestTrees(terrain, spawns, size);
  applyStandardPlayerOpening(terrain, starts, spawns, seed);

  return {
    seed,
    width: size.width,
    height: size.height,
    terrain,
    starts,
    spawns: spawns.toArray(),
  };
}

// Simple deterministic RNG used by the Black Forest corridor wiggle.
// Keeps a dependency-free Park-Miller LCG so the corridor shape is
// reproducible from the seed alone.
function createBlackForestWiggleRng(seed: string): () => number {
  let state = seedToNumber(seed);
  return () => {
    state = (state * 48271) % 0x7fffffff;
    return state / 0x7fffffff;
  };
}
