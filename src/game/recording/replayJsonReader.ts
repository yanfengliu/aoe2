import type { SessionTickEntry } from 'civ-engine';

import { createBundleJsonReader } from './bundleJson';
import { createRecordedRows, inspectRecordedTick, traceRecordedTick } from './recordedRows';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Reuse repeated state before collecting the next tick. The live recorder
// has the same private storage, with a writable copy on first inspection.
// This is an optimization only. Leave unknown shapes and arbitrary nesting
// to JSON.parse and the normal bundle validator. In particular, never run
// a recursive comparison or clone on deeply nested file input.
export function createReplayJsonReader(label: string, mode: 'writable' | 'trace' = 'writable') {
  const retain = createRecordedRows();
  return createBundleJsonReader(label, (key, value, depth) => {
    if (key !== 'ticks' || depth > 64 || !isRecord(value)
        || !isRecord(value.diff) || !isRecord(value.diff.state)
        || !isRecord(value.diff.state.set)) return value;
    // Component columns are optional here. The reader and replayer still
    // validate the timeline, commands and checkpoints.
    const tick = value as unknown as SessionTickEntry;
    retain(tick);
    return mode === 'trace' ? traceRecordedTick(tick) : inspectRecordedTick(tick);
  });
}
