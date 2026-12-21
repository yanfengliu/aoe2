// Landing sites shared by player orders and the computer's ferry.
import type { Position } from 'civ-engine';
import type { TerrainComponent } from '../types';
import type { GameWorld } from './pureHelpers';

interface Landing {
  beach: Position;
  approach: Position;
}

export interface FerryRoutes {
  islandAt(position: Position): number;
  nearestLanding(
    ship: Position,
    island: number,
    canReach: (x: number, y: number) => boolean,
    near?: Position,
    canSail?: (x: number, y: number) => boolean,
  ): Landing | null;
}

/** Water never changes during a match. Label continents and seas once, on
 *  the first crossing, for all owners in this world. These labels
 *  decide whether a sea separates two points. The caller supplies current
 *  walking routes for the few decisions that actually move a ship. */
export function createFerryRoutes(world: GameWorld): FerryRoutes {
  const { width, height } = world.grid;
  const shores = new Map<number, Set<number>>();
  let regions: Int32Array | undefined;

  function indexTerrain(): Int32Array {
    const size = width * height;
    const water = new Uint8Array(size);
    for (const tile of world.query('terrain', 'position')) {
      if (world.getComponent<TerrainComponent>(tile, 'terrain')?.kind !== 'water') continue;
      const p = world.getComponent<Position>(tile, 'position')!;
      water[p.y * width + p.x] = 1;
    }
    // Positive labels are land, negative labels are water. Each sea
    // collects only the dry cells its ships can sail alongside.
    const labels = new Int32Array(size);
    const queue = new Int32Array(size);
    for (let start = 0; start < size; start++) {
      if (labels[start] !== 0) continue;
      const region = water[start] ? -(start + 1) : start + 1;
      const shore = region < 0 ? new Set<number>() : undefined;
      if (shore) shores.set(region, shore);
      labels[start] = region;
      queue[0] = start;
      let tail = 1;
      for (let head = 0; head < tail; head++) {
        const index = queue[head];
        const x = index % width;
        if (x > 0) visit(index - 1);
        if (x + 1 < width) visit(index + 1);
        if (index >= width) visit(index - width);
        if (index + width < size) visit(index + width);
      }

      function visit(neighbor: number): void {
        if (water[neighbor] !== water[start]) {
          shore?.add(neighbor);
        } else if (labels[neighbor] === 0) {
          labels[neighbor] = region;
          queue[tail++] = neighbor;
        }
      }
    }
    return labels;
  }

  function regionAt({ x, y }: Position): number {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    regions ??= indexTerrain();
    return regions[y * width + x];
  }

  return {
    islandAt: (position) => Math.max(0, regionAt(position)),
    nearestLanding(ship, island, canReach, near = ship, canSail) {
      const sea = regionAt(ship);
      const shore = shores.get(sea);
      if (!shore || !regions || island <= 0) return null;
      let best = -1;
      let landing: Landing | null = null;
      let distance = Number.POSITIVE_INFINITY;
      for (const index of shore) {
        if (regions[index] !== island) continue;
        const x = index % width;
        const y = Math.floor(index / width);
        const d = Math.abs(near.x - x) + Math.abs(near.y - y);
        if (d > distance || (d === distance && index >= best) || !canReach(x, y)) continue;
        // Same sea, with an open route to this side of the beach. A Fish
        // Trap can block an approach even though the terrain is water.
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
          const approach = { x: x + dx, y: y + dy };
          if (regionAt(approach) !== sea || (canSail && !canSail(approach.x, approach.y))) continue;
          best = index;
          distance = d;
          landing = { beach: { x, y }, approach };
          break;
        }
      }
      return landing;
    },
  };
}
