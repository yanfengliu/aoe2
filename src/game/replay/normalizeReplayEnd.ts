import type { ReplayBundle } from './ReplayController';
import { replayTickBoundsError } from './replayTickBounds';

function checkRange(bundle: ReplayBundle): void {
  const reason = replayTickBoundsError(bundle);
  if (reason) throw new Error(reason);
}

/**
 * Early complete exports sometimes left endTick at startTick even after
 * recording later steps. Give the viewer, seek engine and inspector the same
 * range without changing the source. An incomplete sink only guarantees its
 * durable prefix, regardless of any later records still in memory.
 */
export function normalizeReplayEnd(bundle: ReplayBundle): ReplayBundle {
  checkRange(bundle);
  const { metadata } = bundle;
  if (metadata.incomplete) return bundle;
  const persistedEndTick = metadata.persistedEndTick ?? metadata.startTick;
  let endTick = Math.max(metadata.endTick, persistedEndTick);
  // A spread over the entire tick log can exceed the runtime argument limit.
  for (const entry of bundle.ticks) {
    if (Number.isSafeInteger(entry.tick)) endTick = Math.max(endTick, entry.tick);
  }
  if (endTick === metadata.endTick && persistedEndTick === metadata.persistedEndTick) return bundle;
  const normalized = {
    ...bundle,
    metadata: { ...metadata, persistedEndTick, endTick, durationTicks: endTick - metadata.startTick },
  };
  // A single corrupt tail entry must not create an unsupported seek range.
  checkRange(normalized);
  return normalized;
}
