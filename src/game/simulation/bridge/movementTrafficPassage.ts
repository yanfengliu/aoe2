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

// Include both mouths of a run of at least two passable narrow tiles.
// Two walls beyond a dead end do not make a longer queue.
export function longHaulStep(from: Position, direction: Position, canWalk: CanWalk): boolean {
  const { x, y } = from;
  const { x: dx, y: dy } = direction;
  const narrow = (n: number) => enclosed(x + n * dx, y + n * dy, dx !== 0, canWalk);
  if (!canWalk(x + dx, y + dy)) return false;
  const here = narrow(0);
  const ahead = narrow(1);
  return (here && ahead)
    || (here && canWalk(x - dx, y - dy) && narrow(-1))
    || (ahead && canWalk(x + 2 * dx, y + 2 * dy) && narrow(2));
}
