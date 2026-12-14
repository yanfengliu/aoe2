import type { SessionMetadata } from 'civ-engine';

export function isReplayTick(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// The engine enumerates missing ticks for a requested seek or self-check.
// Validate against the size of the actual log before any loop over its
// claimed range. A failed step consumes its number without a normal tick.
export function replayTickBoundsError(bundle: {
  readonly metadata: Partial<SessionMetadata>;
  readonly ticks: readonly unknown[];
}): string | null {
  const invalid = 'Invalid replay tick bounds: ';
  if (!bundle?.metadata || !Array.isArray(bundle.ticks)) return invalid + 'expected metadata and ticks';
  const { startTick, endTick, persistedEndTick, incomplete, failedTicks } = bundle.metadata;
  if (!isReplayTick(startTick)) return invalid + 'metadata.startTick must be a nonnegative safe integer';
  if (!isReplayTick(endTick) || endTick < startTick) {
    return invalid + 'metadata.endTick must be a safe integer at or after startTick';
  }
  if (incomplete !== undefined && typeof incomplete !== 'boolean') return invalid + 'metadata.incomplete must be boolean';
  if ((incomplete || persistedEndTick !== undefined)
      && (!isReplayTick(persistedEndTick) || persistedEndTick < startTick)) {
    return invalid + 'metadata.persistedEndTick must be a safe integer at or after startTick';
  }
  if (failedTicks !== undefined && (!Array.isArray(failedTicks) || !failedTicks.every(isReplayTick))) {
    return invalid + 'metadata.failedTicks must be an array of nonnegative safe integers';
  }
  // Older live exports could leave endTick at startTick after a checkpoint.
  // A failed sink, conversely, guarantees only its last durable checkpoint.
  const persisted = persistedEndTick ?? startTick;
  const end = incomplete ? persisted : Math.max(endTick, persisted);
  if (end - startTick > bundle.ticks.length + (failedTicks?.length ?? 0)) {
    return 'tick entries missing in (' + startTick + ', ' + end + ']: range exceeds the recorded steps';
  }
  return null;
}
