// Spec 2 (annotation-ui v0.1.5) AO-7c: read / restore / list path for
// IndexedDBMirror — reconstructing a SessionBundle and enumerating prior
// sessions from the per-stream stores.

import type {
  CommandExecutionResult,
  Marker,
  SessionBundle,
  SessionMetadata,
  SessionSnapshotEntry,
  SessionTickEntry,
  TickFailure,
} from 'civ-engine';
import { SESSION_BUNDLE_SCHEMA_VERSION } from 'civ-engine';

import {
  IncompleteSessionError,
  SchemaMismatchError,
  SessionNotFoundError,
} from './IndexedDBMirrorErrors';
import { reembedBundle } from './bundleExport';
import { createRecordedRows, inspectRecordedTick } from './recordedRows';
import {
  _countByPrefix,
  _read,
  _readAll,
  _readAllByPrefix,
} from './IndexedDBMirrorQueries';
import {
  STORE_NAMES,
  type AttachmentRow,
  type PriorSessionDescriptor,
  type SessionMetaRow,
} from './IndexedDBMirrorSchema';

// Tick rows have a compound [sessionId, tick] primary key. A session may
// have gigabytes of diff payloads. Listing it only needs the last key.
function lastTick(db: IDBDatabase, sessionId: string, start: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAMES.ticks, 'readonly');
    const range = IDBKeyRange.bound([sessionId], [sessionId, Number.MAX_SAFE_INTEGER]);
    const request = tx.objectStore(STORE_NAMES.ticks).openKeyCursor(range, 'prev');
    let end = start;
    request.onsuccess = () => {
      const key = request.result?.primaryKey;
      if (Array.isArray(key) && typeof key[1] === 'number') end = Math.max(start, key[1]);
    };
    tx.oncomplete = () => resolve(end);
    tx.onabort = () => reject(tx.error ?? new Error('Could not read the last recorded tick'));
  });
}

// Queue each page inside the success handler to keep one consistent
// transaction. The last key is excluded from the next page. In particular
// the keys need not start at zero or be consecutive after an interruption.
const TICKS_PER_PAGE = 32;
type TickRow = { tick: number; entry: SessionTickEntry };

function queueTickReads(
  tx: IDBTransaction,
  sessionId: string,
  fail: (error: unknown) => void,
): SessionTickEntry[] {
  const store = tx.objectStore(STORE_NAMES.ticks);
  const ticks: SessionTickEntry[] = [];
  const retain = createRecordedRows();

  function page(previous?: number): void {
    const lower = previous === undefined ? [sessionId] : [sessionId, previous];
    const range = IDBKeyRange.bound(lower, [sessionId, '\uffff'], previous !== undefined);
    const request = store.getAll(range, TICKS_PER_PAGE);
    request.onsuccess = () => {
      try {
        const rows = request.result as TickRow[];
        for (const { entry } of rows) {
          if (entry?.diff?.state?.set) retain(entry);
          ticks.push(entry);
        }
        if (rows.length === TICKS_PER_PAGE) page(rows[rows.length - 1]!.tick);
      } catch (error) {
        fail(error);
      }
    };
  }
  page();
  return ticks;
}

/** AO-7c: list all sessions in IDB with descriptor metadata. */
export async function listSessions(
  db: IDBDatabase,
): Promise<readonly PriorSessionDescriptor[]> {
  const metaRows = await _readAll<SessionMetaRow>(db, STORE_NAMES.meta);
  const result: PriorSessionDescriptor[] = [];
  for (const row of metaRows) {
    const markerCount = await _countByPrefix(db, STORE_NAMES.markers, row.sessionId);
    // A clean stop finalizes metadata. An interrupted session still has
    // its opening time, so read the last persisted tick from the index.
    const endTick = row.closed
      ? row.metadata.endTick
      : await lastTick(db, row.sessionId, row.metadata.startTick);
    result.push({
      sessionId: row.sessionId,
      recordedAt: row.createdAt,
      startTick: row.metadata.startTick,
      endTick,
      markerCount,
      schemaVersion: row.schemaVersion,
      closedNormally: row.closed,
    });
  }
  // Sort recordedAt desc so most recent surfaces first.
  result.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  return result;
}

/** Full-review H4: recompute the tick extent of a session that was never
 *  cleanly closed (a crash / refresh mid-recording) from the durably persisted
 *  ticks + snapshots, so the bundle is replayable up to the last recorded tick
 *  instead of being frozen at `startTick`. We do NOT set `incomplete` — the
 *  data up to `endTick` is what actually persisted (we read it here), and
 *  replay re-simulates from the initial snapshot, so `replayableUpperBound`
 *  should be the last recorded tick, not the last periodic snapshot. */
function recomputeCrashRecoveredMeta(
  base: SessionMetadata,
  ticks: readonly SessionTickEntry[],
  snapshots: readonly SessionSnapshotEntry[],
): SessionMetadata {
  const lastTick = ticks.length > 0 ? ticks[ticks.length - 1]!.tick : base.startTick;
  const lastSnapshotTick =
    snapshots.length > 0 ? snapshots[snapshots.length - 1]!.tick : base.startTick;
  const endTick = Math.max(base.startTick, lastTick);
  return {
    ...base,
    endTick,
    persistedEndTick: Math.max(base.startTick, lastSnapshotTick),
    durationTicks: endTick - base.startTick,
  };
}

/** AO-7c: reconstruct a SessionBundle from the per-stream stores.
 *  Throws SessionNotFoundError / SchemaMismatchError / IncompleteSessionError. */
export async function reconstructBundle(
  db: IDBDatabase,
  sessionId: string,
): Promise<SessionBundle> {
  const { bundle } = await readStoredBundle(db, sessionId);
  // Only public readers get writable, independent views. Export serializes
  // the compact entries directly, without materializing a second history.
  return { ...bundle, ticks: bundle.ticks.map(entry => entry?.diff?.state?.set ? inspectRecordedTick(entry) : entry) };
}

export async function exportStoredBundle(db: IDBDatabase, sessionId: string): Promise<Blob> {
  const { bundle, attachmentRows } = await readStoredBundle(db, sessionId);
  // Reuse bytes from the same transaction, even if another tab has
  // overwritten or discarded the attachment since we finished reading.
  const sidecars = new Map(attachmentRows.map(row => [row.attachmentId, row.bytes]));
  return reembedBundle(bundle, (id) => {
    const bytes = sidecars.get(id);
    if (!bytes) throw new Error(`exportPriorSession: attachment ${id} bytes not found in IDB`);
    return bytes;
  });
}

interface StoredSession {
  bundle: SessionBundle;
  attachmentRows: AttachmentRow[];
}

function checkedMeta(sessionId: string, metaRow: SessionMetaRow | undefined): SessionMetaRow {
  if (!metaRow) throw new SessionNotFoundError(sessionId);
  if (metaRow.schemaVersion !== SESSION_BUNDLE_SCHEMA_VERSION) {
    throw new SchemaMismatchError(sessionId, metaRow.schemaVersion, SESSION_BUNDLE_SCHEMA_VERSION);
  }
  if (!metaRow.initialSnapshot) {
    throw new IncompleteSessionError(sessionId, 'initial_snapshot_missing');
  }
  return metaRow;
}

// Match the writer's all-store flush. Keeping the requests, including
// every page of ticks, in this transaction prevents concurrent appends
// or discards from splitting the history across two points in time.
function readStoredBundle(db: IDBDatabase, sessionId: string): Promise<StoredSession> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.values(STORE_NAMES), 'readonly');
    const meta = tx.objectStore(STORE_NAMES.meta).get(sessionId);
    tx.onabort = () => reject(tx.error ?? new Error('Could not read the recording'));
    function fail(error: unknown): void {
      reject(error);
      tx.abort();
    }
    meta.onsuccess = () => {
      try {
        const row = checkedMeta(sessionId, meta.result);
        const finish = queueSessionReads(tx, sessionId, row, fail);
        tx.oncomplete = () => {
          try { resolve(finish()); } catch (error) { reject(error); }
        };
      } catch (error) {
        fail(error);
      }
    };
  });
}

function queueSessionReads(
  tx: IDBTransaction,
  sessionId: string,
  metaRow: SessionMetaRow,
  fail: (error: unknown) => void,
): () => StoredSession {
  const ticks = queueTickReads(tx, sessionId, fail);
  const commands = _readAllByPrefix<{ cmd: SessionBundle['commands'][number] }>(tx, STORE_NAMES.commands, sessionId);
  const executions = _readAllByPrefix<{ exec: CommandExecutionResult }>(tx, STORE_NAMES.executions, sessionId);
  const failures = _readAllByPrefix<{ failure: TickFailure }>(tx, STORE_NAMES.failures, sessionId);
  const checkpoints = _readAllByPrefix<{ snapshot: SessionSnapshotEntry }>(tx, STORE_NAMES.snapshots, sessionId);
  const markers = _readAllByPrefix<{ marker: Marker }>(tx, STORE_NAMES.markers, sessionId);
  const attachments = _readAllByPrefix<AttachmentRow>(tx, STORE_NAMES.attachments, sessionId);

  return () => {
    // Primary keys already sort by sequence or tick, except markers,
    // which are keyed by ID and presented in time order.
    const snapshots = checkpoints.result.map(r => r.snapshot);
    const metadata = metaRow.closed
      ? metaRow.metadata
      : recomputeCrashRecoveredMeta(metaRow.metadata, ticks, snapshots);
    // A no-step disconnect can supersede the initial frame at the same tick.
    const first = snapshots[0]?.tick === metadata.startTick ? snapshots[0] : undefined;
    const bundle: SessionBundle = {
      schemaVersion: SESSION_BUNDLE_SCHEMA_VERSION,
      metadata,
      initialSnapshot: first?.snapshot ?? metaRow.initialSnapshot,
      ticks,
      commands: commands.result.map(r => r.cmd),
      executions: executions.result.map(r => r.exec),
      failures: failures.result.map(r => r.failure),
      snapshots: first ? snapshots.slice(1) : snapshots,
      markers: markers.result.map(r => r.marker).sort((a, b) => a.tick - b.tick || a.id.localeCompare(b.id)),
      attachments: attachments.result.map(r => r.descriptor),
    };
    return { bundle, attachmentRows: attachments.result };
  };
}

/** AO-7d: read sidecar attachment bytes by id. */
export function readAttachmentBytes(
  db: IDBDatabase,
  sessionId: string,
  attachmentId: string,
): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAMES.attachments, 'readonly');
    const store = tx.objectStore(STORE_NAMES.attachments);
    const req = store.get([sessionId, attachmentId]);
    req.onsuccess = () => {
      const row = req.result as AttachmentRow | undefined;
      if (!row) {
        // Distinguish "session unknown" from "attachment unknown" —
        // caller can choose to handle. We throw on session unknown
        // (consistent with discard / reconstruct) but null on
        // attachment-unknown-within-known-session.
        _read<SessionMetaRow>(db, STORE_NAMES.meta, sessionId)
          .then((meta) => {
            if (!meta) reject(new SessionNotFoundError(sessionId));
            else resolve(null);
          })
          .catch(reject);
        return;
      }
      resolve(row.bytes);
    };
    req.onerror = () => reject(req.error ?? new Error('readAttachmentBytes failed'));
  });
}
