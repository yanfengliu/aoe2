import type { SessionBundle } from 'civ-engine';

import { TIER_3_SLOTS } from '../simulation/bridge/bridgeStateSerialize';

import type { ReplayBundle, ReplayController } from './ReplayController';

export type LoadCurrentSessionStatus =
  | 'no-bundle'
  | 'no-payloads'
  | 'ok'
  | 'error';

export interface LoadCurrentSessionResult {
  readonly status: LoadCurrentSessionStatus;
  readonly error?: Error;
}

export interface LoadCurrentSessionDeps {
  readonly replayController: Pick<ReplayController, 'enterReplay' | 'mode'>;
  readonly recording: { bundle(): SessionBundle | null };
}

// The engine needs submissions to replay forward. A recording that never
// advanced can still show its initial checkpoint with pending player input.
export function canOpenRecordedSession(bundle: SessionBundle): boolean {
  if (bundle.commands.length) return true;
  const { metadata, initialSnapshot } = bundle;
  if (metadata.startTick !== metadata.endTick || metadata.persistedEndTick > metadata.startTick
      || !initialSnapshot || !('state' in initialSnapshot)) return false;
  const pending = initialSnapshot.state[TIER_3_SLOTS.pendingHumanCommands];
  return Array.isArray(pending) && pending.length > 0;
}

export function loadCurrentSessionAsReplay(
  deps: LoadCurrentSessionDeps,
): LoadCurrentSessionResult {
  const bundle = deps.recording.bundle();
  if (!bundle) {
    return { status: 'no-bundle' };
  }
  if (!canOpenRecordedSession(bundle)) {
    return { status: 'no-payloads' };
  }
  try {
    // RecordingService writes `SessionBundle<Record<string, never>>` because
    // it stays generic over GameCommands; the live world that produced the
    // bundle uses the typed GameCommands surface, so the runtime shape is
    // identical. Cast through `unknown` to bridge the two generic
    // instantiations without losing type safety at the call site.
    deps.replayController.enterReplay(bundle as unknown as ReplayBundle);
  } catch (err) {
    return { status: 'error', error: err instanceof Error ? err : new Error(String(err)) };
  }
  return { status: 'ok' };
}
