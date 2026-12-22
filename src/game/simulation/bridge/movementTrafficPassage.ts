import type { Position } from 'civ-engine';
import { UNIT_SUBGRID_RESOLUTION, UNIT_SUBGRID_STEP_PER_TICK } from './pureHelpers';

// Leave ordinary traffic alone for four base-speed crossings. In a
// sustained two-way queue a carrier used to wait for starvation relief
// at each successive tile, taking minutes to traverse a short passage.
export const HAUL_QUEUE_TICKS = Math.ceil(4 * UNIT_SUBGRID_RESOLUTION / UNIT_SUBGRID_STEP_PER_TICK);

type CanWalk = (x: number, y: number) => boolean;

function enclosed(x: number, y: number, horizontal: boolean, canWalk: CanWalk): boolean {
  return horizontal
    ? !canWalk(x, y - 1) && !canWalk(x, y + 1)
    : !canWalk(x - 1, y) && !canWalk(x + 1, y);
}

// At a bend the corner itself can be open on one side. Check both
// ends of the crossing so the lane reaches the turn.
export function crossesNarrowCell(from: Position, to: Position, canWalk: CanWalk): boolean {
  const horizontal = from.x !== to.x;
  return enclosed(from.x, from.y, horizontal, canWalk) || enclosed(to.x, to.y, horizontal, canWalk);
}

// Include both mouths of a run of at least two narrow tiles. A single
// tile between opposite turns also funnels both flows into one queue.
// A straight doorway with open approaches keeps the ordinary priority.
export function longHaulStep(from: Position, direction: Position, canWalk: CanWalk): boolean {
  const { x, y } = from;
  const { x: dx, y: dy } = direction;
  const narrow = (n: number) => enclosed(x + n * dx, y + n * dy, dx !== 0, canWalk);
  if (!canWalk(x + dx, y + dy)) return false;
  const here = narrow(0);
  const ahead = narrow(1);
  if (here && ahead) return true;
  if (!here && !ahead) return false;

  // Check the far mouth as well, whether entering or leaving the gap.
  const far = here ? -1 : 2;
  if (!canWalk(x + far * dx, y + far * dy)) return false;
  if (narrow(far)) return true;

  // Neither mouth is enclosed, so a wall on one side guarantees
  // an opening on the other. Both turns must be present.
  const near = here ? 1 : 0;
  const left = (n: number) => canWalk(x + n * dx + dy, y + n * dy - dx);
  const right = (n: number) => canWalk(x + n * dx - dy, y + n * dy + dx);
  return (!left(near) && !right(far)) || (!right(near) && !left(far));
}
