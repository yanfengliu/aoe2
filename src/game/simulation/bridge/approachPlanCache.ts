import type { Position } from 'civ-engine';

/**
 * Memoize an approach from one start cell, including failed searches.
 * A worker takes about 12.5 ticks to walk one cell. Reusing the plan during
 * that time avoids running A* every tick. A stationary worker can reuse a
 * failure until the terrain or a gate changes. After a ferry trip the same
 * target can be reachable from a new start without any such change.
 *
 * Callers include the mover, its gate access and the target in the key.
 * Mobility or ownership can change between structural revisions.
 */
export interface ApproachPlanCache<TPlan> {
  /** The stored answer, or null when nothing applies to this exact state. */
  get(key: string, revision: number | undefined, position: Position): { plan: TPlan | null } | null;
  set(key: string, revision: number | undefined, position: Position, plan: TPlan | null): void;
  /** Entries held. Exposed for the eviction test; not used by callers. */
  readonly size: number;
}

// Dropping all entries at the limit bounds memory. Every entry can be
// recomputed from the current grid, except the historical replay rule below.
export const APPROACH_CACHE_LIMIT = 4096;

export function createApproachPlanCache<TPlan>(options?: { legacyReplay?: boolean }): ApproachPlanCache<TPlan> {
  const entries = new Map<string, { revision: number; x: number; y: number; plan: TPlan | null }>();
  // Schema 2 recordings remembered failed pairs independently of their
  // start cells. Preserve the separate eviction order for those replays.
  const failures = options?.legacyReplay ? new Map<string, number>() : null;
  return {
    get(key, revision, position) {
      if (revision === undefined) return null;
      if (failures?.get(key) === revision) return { plan: null };
      const entry = entries.get(key);
      if (!entry || entry.revision !== revision || entry.x !== position.x || entry.y !== position.y) return null;
      return entry;
    },
    set(key, revision, position, plan) {
      if (revision === undefined) return;
      if (failures) {
        if (plan === null) {
          if (failures.size >= APPROACH_CACHE_LIMIT) failures.clear();
          failures.set(key, revision);
        } else failures.delete(key);
      }
      if (entries.size >= APPROACH_CACHE_LIMIT) entries.clear();
      entries.set(key, { revision, x: position.x, y: position.y, plan });
    },
    get size() {
      return entries.size;
    },
  };
}
