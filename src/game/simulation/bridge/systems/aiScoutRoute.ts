import type { Position } from 'civ-engine';
import type { WanderBoundsComponent } from '../../types';
import { manhattanDistance } from '../pureHelpers';

type CellQuery = (x: number, y: number) => boolean;
type Grid = { width: number; height: number };
interface Knowledge {
  explored: CellQuery;
  passable: CellQuery;
  dangerous: CellQuery;
  reserved?: CellQuery;
  patrol?: WanderBoundsComponent;
}

const localWalk = 16;
const longestDetour = 32;
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
interface Stop extends Position {
  steps: number;
  previous?: Stop;
}

// Keep the path back to the scout until we have chosen a safe leg.
function visit(
  { width, height }: Grid, at: Position, passable: CellQuery,
  consider: (stop: Stop) => boolean,
): void {
  const queue: Stop[] = [{ ...at, steps: 0 }];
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
      const stop = { x, y, steps, previous: current };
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

// The move order carries an endpoint. The ordinary mover can choose a
// different path, including a shorter one through a known threat. Every
// cell on a walk no longer than the safe one must be within this combined
// distance of the two endpoints, even on maps with walls or equal routes.
export function exposedScoutWalk(
  grid: Grid, at: Position, end: Position, dangerous: CellQuery, steps = manhattanDistance(at, end),
): boolean {
  const extra = Math.floor((steps - manhattanDistance(at, end)) / 2);
  const right = Math.min(grid.width - 1, Math.max(at.x, end.x) + extra);
  const bottom = Math.min(grid.height - 1, Math.max(at.y, end.y) + extra);
  for (let y = Math.max(0, Math.min(at.y, end.y) - extra); y <= bottom; y++) {
    const dy = Math.abs(y - at.y) + Math.abs(y - end.y);
    for (let x = Math.max(0, Math.min(at.x, end.x) - extra); x <= right; x++) {
      if (dy + Math.abs(x - at.x) + Math.abs(x - end.x) <= steps && dangerous(x, y)) return true;
    }
  }
  return false;
}

function safeLeg(grid: Grid, at: Position, leg: number, stop: Stop | undefined, dangerous: CellQuery) {
  while (stop?.steps) {
    if (stop.steps <= leg && !exposedScoutWalk(grid, at, stop, dangerous, stop.steps)) {
      return { x: stop.x, y: stop.y };
    }
    stop = stop.previous;
  }
  return null;
}

// The fallback patrol can range as far out as its current cell, then
// reflects back toward the original box. A route around a blocked corner
// can require a step beyond that moving edge.
function inPatrol(p: Position, box: WanderBoundsComponent, from?: Position): boolean {
  return p.x >= Math.min(box.minX, from?.x ?? box.minX) && p.x <= Math.max(box.maxX, from?.x ?? box.maxX)
    && p.y >= Math.min(box.minY, from?.y ?? box.minY) && p.y <= Math.max(box.maxY, from?.y ?? box.maxY);
}

// A scout can turn indefinitely between two riverbank cells even when
// there is a way out behind it. Try one visible leg back toward the box,
// or along its outskirts if already inside. Leave open ground to wander.
export function scoutPatrolLeg(
  grid: Grid, at: Position, radius: number, box: WanderBoundsComponent,
  available: CellQuery, dangerous: CellQuery,
): Position | null {
  const leg = Math.floor(radius);
  if (leg < 3) return null;
  const outside = !inPatrol(at, box);
  const centre = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  let nearby = 0;
  let best: Stop | undefined;
  let bestScore = -Infinity;
  visit(grid, at, (x, y) => available(x, y) && !dangerous(x, y), stop => {
    if (stop.steps > leg) return true;
    // Four neighbours and eight more at distance two make an open patch.
    if (stop.steps <= 2 && ++nearby === 12) return true;
    if (stop.steps < leg || manhattanDistance(at, stop) <= 2) return false;
    if (!outside && !inPatrol(stop, box)) return false;
    const score = outside
      ? -Math.max(0, box.minX - stop.x, stop.x - box.maxX) - Math.max(0, box.minY - stop.y, stop.y - box.maxY)
      : manhattanDistance(centre, stop);
    if (score > bestScore) {
      bestScore = score;
      best = stop;
    }
    return false;
  });
  return safeLeg(grid, at, leg, best, dangerous);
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
  let best: Stop | undefined;
  let boxedIn = knowledge.patrol;
  let returnToPatrol: Stop | undefined;
  let bestScore = post ? -manhattanDistance(at, post) : 0;
  visit(grid, at, (x, y) => knowledge.explored(x, y)
    && knowledge.passable(x, y) && !knowledge.dangerous(x, y), stop => {
    if (stop.steps > longestDetour || (best && stop.steps > localWalk)) return true;
    // Use the same safe walk to rejoin the patrol only if no frontier
    // wins and the ordinary patrol cannot leave this cell on either axis.
    if (boxedIn) {
      if (stop.steps === 1 && inPatrol(stop, boxedIn, at)) boxedIn = undefined;
      else if (inPatrol(stop, boxedIn)) {
        returnToPatrol = stop;
        boxedIn = undefined;
      }
    }
    // Short walks also have to pay for the wait until the next decision.
    const score = post ? -manhattanDistance(stop, post) : fresh(stop.x, stop.y) / (stop.steps + 4);
    if (score > bestScore) {
      bestScore = score;
      best = stop;
    }
    return !!post && score >= -1;
  });
  return safeLeg(grid, at, leg, best ?? returnToPatrol, knowledge.dangerous);
}

// A surrounded scout has to cross more dangerous ground. Look one
// visible leg ahead for a route that clears the whole area.
export function scoutWithdrawal(
  grid: Grid, at: Position, radius: number, passable: CellQuery, clearance: (x: number, y: number) => number,
): Position | null {
  let best: Position | null = null;
  let bestGap = clearance(at.x, at.y);
  visit(grid, at, passable, ({ x, y, steps }) => {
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
