import type { Position } from 'civ-engine';
import { manhattanDistance } from '../pureHelpers';

type CellQuery = (x: number, y: number) => boolean;
type Grid = { width: number; height: number };
interface Knowledge {
  explored: CellQuery;
  passable: CellQuery;
  dangerous: CellQuery;
  reserved?: CellQuery;
}

const localWalk = 16;
const longestDetour = 32;
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
interface Stop extends Position {
  steps: number;
  first: Position;
}

// Keep the first leg of the shortest known walk to each candidate. It
// ends within the scout's current line of sight. Occupancy can change on
// later legs, so the next decision will plan them from the new position.
function visit(
  { width, height }: Grid, at: Position, leg: number, passable: CellQuery,
  consider: (stop: Stop) => boolean,
): void {
  const queue: Stop[] = [{ ...at, steps: 0, first: at }];
  const seen = new Uint8Array(width * height);
  seen[at.y * width + at.x] = 1;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    const steps = current.steps + 1;
    for (const [dx, dy] of directions) {
      const x = current.x + dx, y = current.y + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const k = y * width + x;
      if (seen[k]) continue;
      seen[k] = 1;
      if (!passable(x, y)) continue;
      const stop = { x, y, steps, first: steps <= leg ? { x, y } : current.first };
      if (consider(stop)) return;
      queue.push(stop);
    }
  }
}

// Prefix sums share the sight queries between nearby candidates. Build
// only the rows we visit. The vision disk is Euclidean, unlike walking.
function freshGround({ width, height }: Grid, radius: number, knowledge: Knowledge) {
  const rows: Uint16Array[] = [];
  function row(y: number): Uint16Array {
    if (rows[y]) return rows[y];
    const sums = new Uint16Array(width + 1);
    for (let x = 0; x < width; x++) {
      sums[x + 1] = sums[x] + Number(!knowledge.explored(x, y) && !knowledge.reserved?.(x, y));
    }
    rows[y] = sums;
    return sums;
  }
  const leg = Math.floor(radius);
  const spans = Array.from({ length: leg + 1 }, (_, d) => Math.floor(Math.sqrt(radius * radius - d * d)));
  return (x: number, y: number) => {
    let n = 0;
    for (let yy = Math.max(0, y - leg); yy <= Math.min(height - 1, y + leg); yy++) {
      const span = spans[Math.abs(yy - y)];
      const sums = row(yy);
      n += sums[Math.min(width, x + span + 1)] - sums[Math.max(0, x - span)];
    }
    return n;
  };
}

/** Prefer a broad frontier to a tiny gap. Beyond a local walk keep
 * searching only if no closer point would reveal any fresh ground.
 * A wounded scout heads for its town instead, even after losing sight
 * of the building that hit it. */
export function scoutWaypoint(
  grid: Grid, at: Position, radius: number, knowledge: Knowledge, post?: Position,
): Position | null {
  const leg = Math.floor(radius);
  if (leg < 1) return null;
  const fresh = freshGround(grid, radius, knowledge);
  let best: Position | null = null;
  let bestScore = post ? -manhattanDistance(at, post) : 0;
  visit(grid, at, leg, (x, y) => knowledge.explored(x, y)
    && knowledge.passable(x, y) && !knowledge.dangerous(x, y), stop => {
    if (stop.steps > longestDetour || (best && stop.steps > localWalk)) return true;
    // Short walks also have to pay for the wait until the next decision.
    const score = post ? -manhattanDistance(stop, post) : fresh(stop.x, stop.y) / (stop.steps + 4);
    if (score > bestScore) {
      bestScore = score;
      best = stop.first;
    }
    return !!post && score >= -1;
  });
  return best;
}

// A surrounded scout has to cross more dangerous ground. Look one
// visible leg ahead for a route that clears the whole area.
export function scoutWithdrawal(
  grid: Grid, at: Position, radius: number, passable: CellQuery, clearance: (x: number, y: number) => number,
): Position | null {
  let best: Position | null = null;
  let bestGap = clearance(at.x, at.y);
  visit(grid, at, radius, passable, ({ x, y, steps }) => {
    if (steps > radius) return true;
    const gap = clearance(x, y);
    if (gap > bestGap) {
      bestGap = gap;
      best = { x, y };
    }
    return bestGap >= 3;
  });
  return best;
}
