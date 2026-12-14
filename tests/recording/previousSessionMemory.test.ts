import 'fake-indexeddb/auto';
import { World, type SessionMetadata, type SessionTickEntry } from 'civ-engine';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IndexedDBMirror, STORE_NAMES } from '../../src/game/recording/IndexedDBMirror';
import { createRecordingService } from '../../src/game/recording/RecordingService';
import * as history from '../../src/game/recording/recordedRows';

const slot = 'aoe2.combatStates';
const soldiers = (entry: SessionTickEntry) => entry.diff.state.set[slot] as [number, { hp: number }][];
const databaseName = () => 'history-' + crypto.randomUUID();

function game() {
  const world = new World({ gridWidth: 4, gridHeight: 4, tps: 10, positionKey: 'position' });
  world.registerSystem({
    name: 'test-army', phase: 'output',
    execute: () => world.setState(slot, [[2, { hp: 20 }], [3, { hp: 300 - world.tick }]]),
  });
  return world;
}

function trackTickReads(abortOnPage?: number, onSecondPage?: () => void) {
  const calls: Array<{ count: number | undefined; tx: IDBTransaction }> = [];
  const read = IDBObjectStore.prototype.getAll;
  vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (this: IDBObjectStore, query, count) {
    const request = read.call(this, query, count);
    if (this.name === STORE_NAMES.ticks) {
      calls.push({ count, tx: this.transaction });
      if (calls.length === 2) onSecondPage?.();
      if (calls.length === abortOnPage) this.transaction.abort();
    }
    return request;
  });
  return calls;
}

afterEach(() => { vi.restoreAllMocks(); });

describe('reading a long recording from browser storage', () => {
  it('lists unfinished sessions from their last key without reading any tick bodies', async () => {
    const world = game();
    const mirror = new IndexedDBMirror({ databaseName: databaseName() });
    try {
      await mirror.open();
      for (const id of ['a', 'aa', 'b']) {
        mirror.recordMeta(id, { sessionId: id, startTick: 17, endTick: 17 } as SessionMetadata, world.serialize());
      }
      for (const tick of [32, 17000, 28]) mirror.recordTick('a', { tick } as SessionTickEntry);
      mirror.recordTick('aa', { tick: 55000 } as SessionTickEntry);
      await mirror.flushAll();
      const calls = trackTickReads();
      const list = await mirror.listSessions();
      expect(Object.fromEntries(list.map(s => [s.sessionId, s.endTick]))).toEqual({ a: 17000, aa: 55000, b: 17 });
      expect(calls).toHaveLength(0);
    } finally { await mirror.close(); }
  });

  it.each([128, 133])('reads %i ticks in one ordered transaction and isolates the public rows', async count => {
    const world = game();
    const rec = createRecordingService({ world, databaseName: databaseName(), snapshotInterval: 41 });
    try {
      for (let t = 0; t < 5; ++t) world.step();
      await rec.start();
      for (let t = 0; t < count; ++t) world.step();
      const live = rec.bundle({ includeEndSnapshot: true })!;
      const expected = JSON.stringify(live.ticks);
      const id = live.metadata.sessionId;
      await rec.stop();
      await rec.start();
      world.step();
      await rec.stop();

      const reads = trackTickReads();
      const inspected = vi.spyOn(history, 'inspectRecordedTick');
      const prior = await rec.loadPriorSessionBundle(id);
      expect(prior.metadata).toMatchObject({ startTick: 5, endTick: 5 + count });
      expect(JSON.stringify(prior.ticks)).toBe(expected);
      expect(reads.length).toBeGreaterThan(1);
      expect(reads.every(r => r.count && r.count <= 64)).toBe(true);
      expect(new Set(reads.map(r => r.tx)).size).toBe(1);
      const raw = inspected.mock.calls.map(([entry]) => entry);
      expect(raw).toHaveLength(count);
      expect(soldiers(raw[0]!)[0]).toBe(soldiers(raw.at(-1)!)[0]);
      expect(soldiers(raw[0]!)[1]).not.toBe(soldiers(raw.at(-1)!)[1]);
      soldiers(prior.ticks[0]!)[0]![1].hp = 0;
      expect(soldiers(prior.ticks.at(-1)!)[0]![1].hp).toBe(20);
      expect(soldiers(raw[0]!)[0]![1].hp).toBe(20);

      inspected.mockClear();
      reads.length = 0;
      const saved = JSON.parse(await (await rec.exportPriorSession(id)).text());
      expect(JSON.stringify(saved.ticks)).toBe(expected);
      expect(saved.snapshots).toEqual(prior.snapshots);
      expect(reads.length).toBeGreaterThan(1);
      expect(reads.every(r => r.count && r.count <= 64)).toBe(true);
      expect(inspected).not.toHaveBeenCalled();
    } finally { await rec.stop(); }
  });

  it.each(['inspect', 'export'] as const)(
    'takes one consistent image for %s when a second connection saves between pages',
    async mode => {
      const options = { databaseName: databaseName(), flushDebounceMs: 60000 };
      const reader = new IndexedDBMirror(options);
      const writer = new IndexedDBMirror(options);
      const world = game();
      const id = 'in-progress';
      const picture = { id: 'preview', mime: 'image/png', ref: { sidecar: true }, sizeBytes: 1 } as const;
      try {
        await reader.open();
        await writer.open();
        writer.recordMeta(id, { sessionId: id, startTick: 0, endTick: 0 } as SessionMetadata, world.serialize());
        for (let i = 1; i <= 97; i++) {
          world.step();
          writer.recordTick(id, { tick: i } as SessionTickEntry);
          if (i === 96 || i === 97) {
            writer.recordSnapshot(id, { tick: i, snapshot: world.serialize() });
            writer.recordAttachment(id, picture, Uint8Array.of(i));
          }
          if (i === 96) await writer.flushAll();
        }

        // Queue an atomic append after page one. It must only affect a later read.
        let save: Promise<void> | undefined;
        trackTickReads(undefined, () => { save = writer.flushAll(); });
        const before = mode === 'inspect' ? await reader.reconstructBundle(id)
          : JSON.parse(await (await reader.exportBundle(id)).text());
        expect(save).toBeDefined();
        await save;
        const after = JSON.parse(await (await reader.exportBundle(id)).text());
        expect(after.ticks).toHaveLength(97);
        expect(after.metadata).toMatchObject({ endTick: 97, persistedEndTick: 97 });
        expect(after.attachments[0].ref.dataUrl).toBe('data:image/png;base64,YQ==');
        expect(before.ticks).toHaveLength(96);
        expect(before.metadata).toMatchObject({ endTick: 96, persistedEndTick: 96 });
        expect(before.snapshots).toHaveLength(1);
        expect(before.snapshots[0].tick).toBe(96);
        if (mode === 'export') expect(before.attachments[0].ref.dataUrl).toBe('data:image/png;base64,YA==');
      } finally {
        await writer.close();
        await reader.close();
      }
    },
  );

  it('rejects an interrupted page without returning a prefix and permits a fresh read', async () => {
    const world = game();
    const rec = createRecordingService({ world, databaseName: databaseName() });
    try {
      await rec.start();
      for (let i = 0; i < 141; ++i) world.step();
      const id = rec.bundle()!.metadata.sessionId;
      await rec.stop();
      trackTickReads(2);
      await expect(rec.loadPriorSessionBundle(id).then(() => 'published')).rejects.toThrow();
      expect((await rec.loadPriorSessionBundle(id)).ticks).toHaveLength(141);
    } finally { await rec.stop(); }
  });
});
