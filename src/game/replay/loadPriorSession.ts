import type { SessionBundle } from 'civ-engine';

import { canOpenRecordedSession } from './loadCurrentSession';

import type { ReplayBundle, ReplayController } from './ReplayController';

export type LoadPriorSessionStatus = 'no-payloads' | 'ok' | 'error' | 'cancelled';

export interface LoadPriorSessionResult {
  readonly status: LoadPriorSessionStatus;
  readonly error?: Error;
}

export interface LoadPriorSessionDeps {
  readonly replayController: Pick<ReplayController, 'enterReplay'>;
  readonly recording: { loadPriorSessionBundle(sessionId: string): Promise<SessionBundle> };
}

// Optional cooperative-cancellation hook. When the caller (e.g. the
// ReplayLoadDialog) wants to bail mid-flight after the bundle await
// resolves but before `enterReplay` mutates state, it can pass a signal
// whose `isCancelled()` returns true. The helper checks once after the
// IDB fetch and short-circuits with `{ status: 'cancelled' }` so the
// caller can stay silent (no toast, no replay-mode entry).
export interface LoadPriorSessionSignal {
  isCancelled(): boolean;
}

/**
 * Slice 3 (replay-load-and-e2e v0.1.10): the helper the MarkerListPanel
 * Replay button delegates to via createApp's `onReplayPriorSession`
 * callback. Mirrors `loadCurrentSessionAsReplay`'s contract for the
 * prior-session source. Reconstruct the bundle from IDB, check that
 * it has replayable input, and call `enterReplay` on success.
 *
 * Errors from `recording.loadPriorSessionBundle` (SessionNotFoundError,
 * SchemaMismatchError, generic) propagate up to the panel's catch so it
 * can surface the right toast wording.
 */
export async function loadPriorSessionAsReplay(
  deps: LoadPriorSessionDeps,
  sessionId: string,
  signal?: LoadPriorSessionSignal,
): Promise<LoadPriorSessionResult> {
  const bundle = await deps.recording.loadPriorSessionBundle(sessionId);
  // Caller may have cancelled (e.g. dialog dismissed) while we awaited
  // the IDB fetch; bail before `enterReplay` mutates controller state.
  if (signal?.isCancelled()) {
    return { status: 'cancelled' };
  }
  if (!canOpenRecordedSession(bundle)) {
    return { status: 'no-payloads' };
  }
  try {
    // RecordingService writes `SessionBundle<Record<string, never>>` because
    // it stays generic over GameCommands; the live world that produced the
    // bundle uses the typed GameCommands surface, so the runtime shape is
    // identical. Cast through `unknown` to bridge the two generic
    // instantiations — same rationale as `loadCurrentSession.ts`.
    deps.replayController.enterReplay(bundle as unknown as ReplayBundle);
  } catch (err) {
    return { status: 'error', error: err instanceof Error ? err : new Error(String(err)) };
  }
  return { status: 'ok' };
}

/** Marker clicks can overlap each other, a dialog or a game load while
 * IndexedDB is reading. Superseded requests own neither the view nor toasts. */
export function createMarkerReplayRequests() {
  let generation = 0;
  return {
    cancel() { generation += 1; },
    async open(deps: LoadPriorSessionDeps, sessionId: string) {
      const request = ++generation;
      const isCancelled = () => request !== generation;
      try {
        const result = await loadPriorSessionAsReplay(deps, sessionId, { isCancelled });
        if (result.status === 'no-payloads') {
          throw new Error('session has no recorded commands; nothing to replay forward');
        }
        if (result.status === 'error') throw result.error ?? new Error('unknown replay error');
      } catch (error) {
        if (!isCancelled()) throw error;
      }
    },
  };
}
