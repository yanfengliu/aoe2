// One decision for a whole occupied crossing. The ordinary queue
// behind it waits. If traffic keeps refilling the crossing, include
// the starved workers at its entrances in that same decision.
import type { Position } from 'civ-engine';

interface Member {
  readonly id: number;
}

export function closedTrafficGroup<T extends Member>(
  mover: T,
  nextFor: (unit: T) => Position | null,
  occupantsAt: (cell: Position) => readonly T[] | undefined,
  participating: (unit: T) => boolean,
  waitingAt: ((cell: Position) => readonly number[] | undefined) | undefined,
  legacyReplay: boolean,
): ReadonlySet<number> | null {
  // Iterative closure. Copying the visited set for each branch used
  // to take seconds per tick with sixteen carriers sharing a doorway.
  const closed = new Set<number>([mover.id]);
  const queue: T[] = [mover];
  const targets = waitingAt ? new Map<number, Position>() : undefined;
  let reachesOrigin = false;
  while (queue.length > 0) {
    const current = queue.pop()!;
    const next = nextFor(current);
    if (!next) return null;
    targets?.set(current.id, next);
    const occupants = occupantsAt(next);
    // An open exit or a blocker that has yet to try a step leaves
    // the ordinary queue to resolve on its own.
    if (!occupants?.some(participating)) return null;
    for (const occupant of occupants) {
      if (occupant.id === mover.id) reachesOrigin = true;
      if (closed.has(occupant.id) || !participating(occupant)) continue;
      closed.add(occupant.id);
      queue.push(occupant);
    }
  }
  if (legacyReplay) return closed;
  // A follower can see the loop without being part of it. Remove
  // that voter first. Only a repeated request into a cell targeted
  // by the loop itself can earn a turn. Never expand from those
  // added voters, or another line can join behind each of them.
  if (!reachesOrigin) closed.delete(mover.id);
  if (waitingAt && targets) {
    if (!reachesOrigin) targets.delete(mover.id);
    for (const destination of targets.values()) {
      for (const waiter of waitingAt(destination) ?? []) closed.add(waiter);
    }
  }
  return closed.has(mover.id) ? closed : null;
}
