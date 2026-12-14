import type { SessionBundle } from 'civ-engine';
import { BUNDLE_READ_BYTES } from '../recording/bundleJson';
import { createReplayJsonReader } from '../recording/replayJsonReader';
import { isReplayTick, replayTickBoundsError } from './replayTickBounds';

export type ParseSessionBundleResult =
  | { readonly ok: true; readonly bundle: SessionBundle }
  | { readonly ok: false; readonly reason: string };

// The engine opens a world before the replay UI receives the bundle.
// Validate every array that a mounted listener expects to be able to read.
const REQUIRED_TOP_LEVEL: ReadonlyArray<keyof SessionBundle> = [
  'schemaVersion',
  'metadata',
  'initialSnapshot',
  'ticks',
  'commands',
  'executions',
  'failures',
  'snapshots',
  'markers',
  'attachments',
];

const REQUIRED_METADATA_FIELDS: ReadonlyArray<keyof SessionBundle['metadata']> = [
  'sessionId',
  'startTick',
  'endTick',
];

const ARRAY_FIELDS: ReadonlyArray<keyof SessionBundle> = [
  'ticks',
  'commands',
  'executions',
  'failures',
  'snapshots',
  'markers',
  'attachments',
];

/**
 * Slice 4 (replay-load-and-e2e v0.1.11): parses raw JSON text from a
 * user-uploaded file into a structurally validated SessionBundle. This
 * checks the fields required for loading and drawing the timeline.
 * Command payloads and snapshot integrity are separate. The civ-engine
 * `SessionReplayer.openAt` rejection path provides the deeper validation
 * at replay time.
 *
 * Returns `{ ok: true, bundle }` for structurally valid input or
 * `{ ok: false, reason }` with a user-friendly message describing the
 * first violation encountered.
 */
export function parseSessionBundleFile(text: string): ParseSessionBundleResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid JSON' };
  }
  return validateSessionBundle(parsed);
}

// Read one slice at a time. A cancelled or superseded dialog may finish its
// current read but must not request more data or publish a partial bundle.
// File access errors propagate separately from malformed JSON.
export async function readSessionBundleFile(
  file: Blob,
  isCancelled: () => boolean = () => false,
): Promise<ParseSessionBundleResult | null> {
  if (isCancelled()) return null;
  const invalid = { ok: false, reason: 'invalid JSON' } as const;
  if (file.size <= BUNDLE_READ_BYTES) {
    const bytes = await file.arrayBuffer();
    if (isCancelled()) return null;
    try {
      return parseSessionBundleFile(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch { return invalid; }
  }
  const reader = createReplayJsonReader('recording');
  for (let start = 0; start < file.size; start += BUNDLE_READ_BYTES) {
    const end = Math.min(start + BUNDLE_READ_BYTES, file.size);
    const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
    if (isCancelled()) return null;
    if (bytes.length !== end - start) throw new Error('Incomplete file read');
    // Match Blob.text() and TextDecoder at the start of legacy UTF-8 files.
    const bom = start === 0 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    try {
      reader.push(bom ? bytes.subarray(3) : bytes);
    } catch (err) {
      if (err instanceof SyntaxError) return invalid;
      throw err;
    }
  }
  try {
    return validateSessionBundle(reader.finish());
  } catch (err) {
    if (err instanceof SyntaxError) return invalid;
    throw err;
  }
}

function validateSessionBundle(parsed: unknown): ParseSessionBundleResult {
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'top-level is not an object' };
  }
  const obj = parsed as Record<string, unknown>;
  for (const field of REQUIRED_TOP_LEVEL) {
    if (!Object.hasOwn(obj, field)) {
      return { ok: false, reason: `missing field ${field}` };
    }
  }
  // Required arrays — must be present (per REQUIRED_TOP_LEVEL above) and
  // typed as arrays. The earlier missing-field loop already flagged
  // absence, so here we only need to type-check.
  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(obj[field])) {
      return { ok: false, reason: `${field} is not an array` };
    }
  }
  const metadata = obj.metadata;
  if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return { ok: false, reason: 'metadata is not an object' };
  }
  const metaObj = metadata as Record<string, unknown>;
  for (const field of REQUIRED_METADATA_FIELDS) {
    if (!Object.hasOwn(metaObj, field)) {
      return { ok: false, reason: `missing field metadata.${String(field)}` };
    }
  }
  if (typeof metaObj.sessionId !== 'string') {
    return { ok: false, reason: 'metadata.sessionId is not a string' };
  }
  if (typeof metaObj.startTick !== 'number' || typeof metaObj.endTick !== 'number') {
    return { ok: false, reason: 'metadata.startTick / endTick must be numbers' };
  }
  if (typeof obj.schemaVersion !== 'number') {
    return { ok: false, reason: 'schemaVersion is not a number' };
  }
  const bundle = parsed as SessionBundle;
  const reason = replayTickBoundsError(bundle) ?? timelineDataError(bundle);
  return reason ? { ok: false, reason } : { ok: true, bundle };
}

// These values reach TimelinePanel, bundleHotspots and the marker list
// after the live bridge has been paused and replaced. Keep format checks
// here limited to fields those listeners read.
function timelineDataError({ metadata, markers, ticks, failures, executions }: SessionBundle): string | null {
  if (metadata.sourceLabel != null && typeof metadata.sourceLabel !== 'string') return 'metadata.sourceLabel is invalid';
  if (metadata.sourceKind != null && typeof metadata.sourceKind !== 'string') return 'metadata.sourceKind is invalid';
  for (const marker of markers) {
    if (!marker || !isReplayTick(marker.tick) || typeof marker.id !== 'string'
        || (marker.text !== undefined && typeof marker.text !== 'string')) {
      return 'markers include an invalid timeline marker';
    }
  }
  for (const entry of ticks) {
    if (!entry || !isReplayTick(entry.tick)
        || (entry.metrics !== null && !Number.isFinite(entry.metrics?.durationMs?.total))) {
      return 'ticks include an invalid tick or duration';
    }
  }
  for (const failure of failures) {
    if (!failure || !isReplayTick(failure.tick) || typeof failure.phase !== 'string'
        || typeof failure.code !== 'string' || typeof failure.message !== 'string') {
      return 'failures include an invalid tick failure';
    }
  }
  for (const execution of executions) {
    if (!execution || !isReplayTick(execution.tick) || typeof execution.executed !== 'boolean'
        || (!execution.executed && (typeof execution.commandType !== 'string'
          || typeof execution.code !== 'string' || typeof execution.message !== 'string'))) {
      return 'executions include an invalid command result';
    }
  }
  return null;
}
