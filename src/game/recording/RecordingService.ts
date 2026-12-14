// Spec 2 (annotation-ui v0.1.5) AO-8: RecordingService — the live-world
// recording surface for aoe2. Wraps civ-engine's SessionRecorder over
// a sync MemorySink (with allowSidecar: true so oversize PNGs route to
// sidecar storage), tees writes into IndexedDBMirror for async crash-
// recovery persistence, and exposes manual export with sidecar
// re-embedding per DESIGN §5.
//
// Per ADR 1: IDB persistence is a write-only mirror. start() ALWAYS
// begins a fresh session — never extends a prior session. Prior
// sessions remain queryable + exportable via listPriorSessions() and
// exportPriorSession(id) for inspection / refresh recovery.
//
// Per ADR 3: this service is for the LIVE human-driven world only.
// Headless playtest agents go through `scripts/playtest.mjs`, which
// runs its own SessionRecorder externally against `bridge.world`. See
// docs/work/16_playtest-loop/historical/threads/done/playtest-loop/DESIGN.md.

import {
  MemorySink,
  SessionRecorder,
  type AttachmentDescriptor,
  type CommandExecutionResult,
  type Marker,
  type NewMarker,
  type RecordedCommand,
  type SessionBundle,
  type SessionMetadata,
  type SessionSink,
  type SessionSnapshotEntry,
  type SessionTickEntry,
  type TickFailure,
  type World,
  type WorldSnapshot,
} from 'civ-engine';

import type { AoeMarkerData } from '../annotations/markerSchema';
import { TIER_3_SLOTS } from '../simulation/bridge/bridgeStateSerialize';
import { assertStableCommands } from '../simulation/commandTransfer';
import { IndexedDBMirror, type PriorSessionDescriptor } from './IndexedDBMirror';
import { SessionNotFoundError } from './IndexedDBMirrorErrors';
import { reembedBundle } from './bundleExport';
import { createRecordedRows, inspectRecordedTick } from './recordedRows';

export type PersistenceErrorListener = (err: Error) => void;

export interface RecordingServiceConfig {
  // Permissive `World` typing — RecordingService only reads world.serialize()
  // / world.tick / observers. It doesn't submit or validate commands so it
  // doesn't need the typed GameCommands surface. Tests construct bare
  // `new World()` and pass it through; production passes `GameWorld`.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly world: World<any, any, any>;
  /** Session label for bundle metadata. Default: 'aoe2-session-<ISO date>'. */
  readonly sourceLabel?: string;
  /** Forwarded to SessionRecorder. Default 1000. Null disables periodic snapshots. */
  readonly snapshotInterval?: number | null;
  /** Skip IndexedDB mirror entirely (e.g., in tests). Default false. */
  readonly inMemoryOnly?: boolean;
  /** Override the IDB database name (tests use this for isolation). */
  readonly databaseName?: string;
}

// SessionSource interface (read-side) — forwarded methods.
import type { SessionSource } from 'civ-engine';

/** A SessionSink+SessionSource that delegates to MemorySink (sync,
 *  hot-path) AND tees each write into the IndexedDBMirror (async,
 *  debounced batch). The recorder reads from the mirror via the
 *  delegated SessionSource methods. */
class TeeSink implements SessionSink, SessionSource {
  private _metadata: SessionMetadata | null = null;
  private _initialSnapshotWritten = false;
  private readonly retainRows = createRecordedRows();

  constructor(
    private readonly memory: MemorySink,
    private readonly mirror: IndexedDBMirror | null,
  ) {}

  // SessionSink
  open(metadata: SessionMetadata): void {
    this.memory.open(metadata);
    this._metadata = metadata;
    // We can't recordMeta yet because IDBMirror.recordMeta requires the
    // initial snapshot. The recorder writes the initial snapshot via
    // writeSnapshot at tick === metadata.startTick immediately after
    // open(), so we capture it there.
  }

  writeTick(entry: SessionTickEntry): void {
    this.retainRows(entry);
    this.memory.writeTick(entry);
    if (this.mirror !== null && this._metadata !== null) {
      this.mirror.recordTick(this._metadata.sessionId, entry);
    }
  }

  writeCommand(command: RecordedCommand): void {
    this.memory.writeCommand(command);
    if (this.mirror !== null && this._metadata !== null) {
      this.mirror.recordCommand(this._metadata.sessionId, command);
    }
  }

  writeCommandExecution(execution: CommandExecutionResult): void {
    this.memory.writeCommandExecution(execution);
    if (this.mirror !== null && this._metadata !== null) {
      this.mirror.recordExecution(this._metadata.sessionId, execution);
    }
  }

  writeTickFailure(failure: TickFailure): void {
    this.memory.writeTickFailure(failure);
    if (this.mirror !== null && this._metadata !== null) {
      this.mirror.recordFailure(this._metadata.sessionId, failure);
    }
  }

  writeSnapshot(entry: SessionSnapshotEntry): void {
    this.memory.writeSnapshot(entry);
    if (this.mirror !== null && this._metadata !== null) {
      // First writeSnapshot is the initial snapshot (recorder writes it
      // at tick === metadata.startTick immediately after open()).
      // Use this snapshot to populate the IDB session_meta row.
      if (!this._initialSnapshotWritten) {
        this._initialSnapshotWritten = true;
        this.mirror.recordMeta(this._metadata.sessionId, this._metadata, entry.snapshot);
      } else {
        this.mirror.recordSnapshot(this._metadata.sessionId, entry);
      }
    }
  }

  writeMarker(marker: Marker): void {
    this.memory.writeMarker(marker);
    if (this.mirror !== null && this._metadata !== null) {
      this.mirror.recordMarker(this._metadata.sessionId, marker);
    }
  }

  writeAttachment(descriptor: AttachmentDescriptor, data: Uint8Array): AttachmentDescriptor {
    const finalDescriptor = this.memory.writeAttachment(descriptor, data);
    if (this.mirror !== null && this._metadata !== null) {
      // Persist bytes only when descriptor is sidecar-stored (otherwise
      // dataUrl carries them in the descriptor itself).
      const isSidecar = 'sidecar' in finalDescriptor.ref;
      this.mirror.recordAttachment(
        this._metadata.sessionId,
        finalDescriptor,
        isSidecar ? data : null,
      );
    }
    return finalDescriptor;
  }

  close(): void {
    this.memory.close();
    // RecordingService.stop() awaits markClosed separately; close() stays sync.
  }

  // SessionSource — forwarded.
  get metadata(): SessionMetadata {
    return this.memory.metadata;
  }
  readSnapshot(tick: number): WorldSnapshot {
    return this.memory.readSnapshot(tick);
  }
  readSidecar(id: string): Uint8Array {
    return this.memory.readSidecar(id);
  }
  ticks(): IterableIterator<SessionTickEntry> {
    return this.memory.ticks();
  }
  commands(): IterableIterator<RecordedCommand> {
    return this.memory.commands();
  }
  executions(): IterableIterator<CommandExecutionResult> {
    return this.memory.executions();
  }
  failures(): IterableIterator<TickFailure> {
    return this.memory.failures();
  }
  markers(): IterableIterator<Marker> {
    return this.memory.markers();
  }
  attachments(): IterableIterator<AttachmentDescriptor> {
    return this.memory.attachments();
  }
  toBundle(): SessionBundle {
    return this.memory.toBundle();
  }
}

export interface RecordingService {
  start(): Promise<void>;
  isRecording(): boolean;
  stop(): Promise<void>;
  addMarker(input: Omit<NewMarker, 'data'> & { data?: AoeMarkerData }): string;
  attachScreenshot(pngBytes: Uint8Array): string;
  /** Add a detached final checkpoint for an export between periodic ones. */
  bundle(options?: { readonly includeEndSnapshot?: boolean }): SessionBundle | null;
  markers(): readonly Marker[];
  exportBundle(): Promise<Blob>;
  listPriorSessions(): Promise<readonly PriorSessionDescriptor[]>;
  exportPriorSession(sessionId: string): Promise<Blob>;
  // Slice 3 (replay-load-and-e2e v0.1.10): reconstructs a SessionBundle
  // for the given prior session id. Used by the MarkerListPanel "Replay"
  // button to feed `replayController.enterReplay(bundle)`. Throws
  // SessionNotFoundError when the IDB mirror is unavailable
  // (inMemoryOnly: true) OR the row is missing, and propagates
  // SchemaMismatchError from the underlying mirror when the persisted
  // schema version differs from the running engine. Attachments stay
  // sidecar-stored; re-embedding only happens on `exportPriorSession`
  // because replay does not need self-contained JSON.
  loadPriorSessionBundle(sessionId: string): Promise<SessionBundle>;
  discardPriorSession(sessionId: string): Promise<void>;
  onPersistenceError(listener: PersistenceErrorListener): () => void;
}

export function createRecordingService(config: RecordingServiceConfig): RecordingService {
  let memorySink = new MemorySink({ allowSidecar: true });
  const persistenceListeners = new Set<PersistenceErrorListener>();
  const emitPersistenceError = (err: Error): void => {
    for (const listener of persistenceListeners) {
      try { listener(err); } catch { /* listener error swallowed */ }
    }
  };

  const mirror: IndexedDBMirror | null = config.inMemoryOnly
    ? null
    : new IndexedDBMirror({
        databaseName: config.databaseName,
        onPersistenceError: emitPersistenceError,
      });

  let recorder: SessionRecorder | null = null;
  let started = false;
  let sessionId: string | null = null;
  let lifecycle: Promise<void> = Promise.resolve();

  // Opening and finalizing are asynchronous; keep one recorder owner at a time.
  function runLifecycle<T>(operation: () => Promise<T>): Promise<T> {
    const next = lifecycle.then(operation);
    lifecycle = next.then(() => undefined, () => undefined); // Keep caller rejection on next.
    return next;
  }

  // Mirror the recorder's terminal checkpoint without writing a new frame
  // to the running session. Repeated reads must leave its history untouched.
  function currentBundle(active: SessionRecorder, includeEndSnapshot = false): SessionBundle {
    const bundle = active.toBundle();
    // Writes stop on the first error. The engine marks the metadata only
    // at disconnect, so preserve the last good checkpoint on live reads too.
    if (active.lastError) return { ...bundle, metadata: { ...bundle.metadata, incomplete: true } };
    const { world } = config;
    const pending = world.getState(TIER_3_SLOTS.pendingHumanCommands);
    const tick = world.tick;
    if (bundle.metadata.incomplete || tick !== bundle.metadata.endTick) return bundle;
    const parked = Array.isArray(pending) && pending.length > 0;
    // Only seal an observed tick. A normal timeline read keeps the original
    // cadence. Pending orders can also update an existing or initial frame.
    const needsEnd = includeEndSnapshot && tick > bundle.metadata.startTick
      && bundle.ticks.at(-1)?.tick === tick && bundle.snapshots.at(-1)?.tick !== tick;
    if (!parked && !needsEnd) return bundle;
    const snapshot = world.serialize();
    const snapshots = bundle.snapshots.filter((entry) => entry.tick !== tick);
    const metadata = { ...bundle.metadata, persistedEndTick: tick };
    if (tick === metadata.startTick) {
      return { ...bundle, metadata, initialSnapshot: snapshot, snapshots };
    }
    snapshots.push({ tick, snapshot });
    return { ...bundle, metadata, snapshots };
  }

  async function closeMirror(): Promise<void> {
    try { await mirror?.close(); } catch (err) {
      emitPersistenceError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  return {
    async start(): Promise<void> {
      assertStableCommands(config.world);
      return runLifecycle(async () => {
        if (started) return;
        // Engine sinks are single-use. Each start attempt owns a fresh session.
        memorySink = new MemorySink({ allowSidecar: true });
        const teeSink = new TeeSink(memorySink, mirror);
        try {
          // Open persistence before connecting. If unavailable, report the
          // error and keep recording in memory; inMemoryOnly skips IDB.
          if (mirror !== null) {
            try {
              await mirror.open();
            } catch (err) {
              emitPersistenceError(err instanceof Error ? err : new Error(String(err)));
            }
          }
          recorder = new SessionRecorder({
            world: config.world,
            sink: teeSink,
            sourceKind: 'session',
            sourceLabel: config.sourceLabel ?? `aoe2-session-${new Date().toISOString()}`,
            snapshotInterval: config.snapshotInterval === undefined ? 1000 : config.snapshotInterval,
          });
          recorder.connect();
          if (recorder.lastError) throw recorder.lastError;
          sessionId = recorder.sessionId;
          started = true;
        } catch (err) {
          try { recorder?.disconnect(); } catch { /* preserve the startup error */ }
          recorder = null;
          sessionId = null;
          await closeMirror();
          throw err;
        }
      });
    },

    isRecording(): boolean {
      return started && recorder !== null;
    },

    async stop(): Promise<void> {
      assertStableCommands(config.world);
      return runLifecycle(async () => {
        if (!started) {
          // Prior-session queries reopen lazily even after recording has stopped.
          await closeMirror();
          return;
        }
        started = false;
        // Capture finalized metadata BEFORE disconnect — toBundle is still
        // safe pre-disconnect, and disconnect may write a terminal snapshot.
        let finalMetadata: SessionMetadata | null = null;
        if (recorder !== null) {
          try {
            finalMetadata = (recorder.toBundle() as SessionBundle).metadata;
          } catch { /* best-effort */ }
          try { recorder.disconnect(); } catch { /* best effort */ }
          // After disconnect, toBundle reflects the terminal snapshot too.
          // Refresh metadata so endTick covers the disconnect-time tick.
          try {
            finalMetadata = (recorder.toBundle() as SessionBundle).metadata;
          } catch { /* best-effort */ }
        }
        if (mirror !== null && sessionId !== null && !mirror.isDisabled()) {
          try {
            await mirror.flushAll();
            // impl-1 fix (Codex MAJOR): write the finalized metadata
            // back to IDB so listSessions / exportPriorSession see the
            // real endTick / durationTicks instead of the stuck-at-start
            // values written at recordMeta time.
            if (finalMetadata !== null) {
              await mirror.updateMeta(sessionId, finalMetadata);
            }
            await mirror.markClosed(sessionId);
          } catch (err) {
            // Best-effort: log + emit but don't throw. The session_meta
            // row stays at closed: false (will surface as "session ended
            // abnormally" in MarkerListPanel's prior-sessions section).
            emitPersistenceError(err instanceof Error ? err : new Error(String(err)));
          }
        }
        recorder = null;
        sessionId = null;
        await closeMirror();
      });
    },

    addMarker(input): string {
      assertStableCommands(config.world);
      if (!recorder) throw new Error('RecordingService.addMarker: not started');
      return recorder.addMarker(input as NewMarker);
    },

    attachScreenshot(pngBytes: Uint8Array): string {
      assertStableCommands(config.world);
      if (!recorder) throw new Error('RecordingService.attachScreenshot: not started');
      return recorder.attach({ mime: 'image/png', data: pngBytes });
    },

    bundle(options): SessionBundle | null {
      assertStableCommands(config.world);
      if (!recorder) return null;
      const bundle = currentBundle(recorder, options?.includeEndSnapshot);
      return { ...bundle, ticks: bundle.ticks.map(inspectRecordedTick) };
    },

    markers(): readonly Marker[] {
      if (!recorder) return [];
      // Per DESIGN §5: tick-desc order. memorySink.markers() returns an
      // IterableIterator over push-order; collect + sort here so the
      // MarkerListPanel consumer doesn't have to.
      const all: Marker[] = [];
      for (const m of memorySink.markers()) all.push(m);
      return all.sort((a, b) => b.tick - a.tick);
    },

    async exportBundle(): Promise<Blob> {
      assertStableCommands(config.world);
      if (!recorder) throw new Error('RecordingService.exportBundle: not started');
      // A concurrent stop/start replaces memorySink while sidecars are read.
      const sink = memorySink;
      const bundle = currentBundle(recorder, true);
      return reembedBundle(bundle, (id) => sink.readSidecar(id));
    },

    async listPriorSessions(): Promise<readonly PriorSessionDescriptor[]> {
      return runLifecycle(async () => {
        if (mirror === null) return [];
        const all = await mirror.listSessions();
        return all.filter((s) => s.sessionId !== sessionId);
      });
    },

    async exportPriorSession(priorId: string): Promise<Blob> {
      return runLifecycle(async () => {
        if (mirror === null) {
          throw new SessionNotFoundError(priorId);
        }
        return mirror.exportBundle(priorId);
      });
    },

    async loadPriorSessionBundle(priorId: string): Promise<SessionBundle> {
      return runLifecycle(async () => {
        if (mirror === null) {
          throw new SessionNotFoundError(priorId);
        }
        return mirror.reconstructBundle(priorId);
      });
    },

    async discardPriorSession(priorId: string): Promise<void> {
      return runLifecycle(async () => {
        if (mirror === null) throw new SessionNotFoundError(priorId);
        if (priorId === sessionId) {
          throw new Error(
            'RecordingService.discardPriorSession: cannot discard the current session; call stop() first',
          );
        }
        await mirror.discard(priorId);
      });
    },

    onPersistenceError(listener: PersistenceErrorListener): () => void {
      persistenceListeners.add(listener);
      return () => {
        persistenceListeners.delete(listener);
      };
    },
  };
}
