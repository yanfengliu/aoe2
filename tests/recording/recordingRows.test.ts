import 'fake-indexeddb/auto';
import { MemorySink, SessionReplayer, World, type SessionBundle, type SessionTickEntry } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';
import { createRecordingService } from '../../src/game/recording/RecordingService';
import * as history from '../../src/game/recording/recordedRows';
import { createReplayJsonReader } from '../../src/game/recording/replayJsonReader';

const COMBAT = 'aoe2.combatStates';
const VISIBILITY = 'aoe2.visibility';

function fixture() {
  const world = new World({ gridWidth: 4, gridHeight: 4, tps: 10, positionKey: 'position' });
  world.registerHandler('mark', () => undefined);
  world.registerSystem({
    name: 'evolving-game',
    phase: 'output',
    execute: () => {
      const t = world.tick;
      const stable = t === 2 ? { maxHp: 50, hp: 10 } : { hp: 10, maxHp: 50 };
      world.setState(COMBAT, [[1, stable], [2, { hp: 10 - t, maxHp: 50 }]]);
      world.setState(VISIBILITY, {
        players: [[1, { explored: t >= 2 ? [0, 1, 2] : [0, 1], sources: [[2, { x: t, y: 0, radius: 1 }]] }]],
      });
      world.setState('other', { untouched: [1, 2, 3] });
    },
  });
  return world;
}

function rows(entry: SessionTickEntry) {
  return entry.diff.state.set[COMBAT] as Array<[number, { hp: number; maxHp: number }]>;
}

function sight(entry: SessionTickEntry) {
  const value = entry.diff.state.set[VISIBILITY] as { players: Array<[number, { explored: number[] }]> };
  return value.players[0]![1].explored;
}

describe('recording changing lists over a long match', () => {
  it('retains one copy of unchanged rows, keeping values, key order and every tick intact', async () => {
    const world = fixture();
    const service = createRecordingService({ world, inMemoryOnly: true });
    const write = vi.spyOn(MemorySink.prototype, 'writeTick');
    try {
      await service.start();
      const expected: string[] = [];
      for (let step = 0; step < 3; step++) {
        world.step();
        expected.push(JSON.stringify(world.getDiff()));
      }
      const entries = write.mock.calls.map(([entry]) => entry);
      expect(entries.map((entry) => JSON.stringify(entry.diff))).toEqual(expected);
      const [one, two, three] = entries;
      expect(rows(one!)[0]).toBe(rows(two!)[0]);
      expect(rows(one!)[1]).not.toBe(rows(two!)[1]);
      expect(rows(two!)[0]).not.toBe(rows(three!)[0]);
      expect(sight(one!)).toBe(sight(two!));
      expect(sight(two!)).not.toBe(sight(three!));
      expect(one!.diff.state.set.other).not.toBe(two!.diff.state.set.other);
      await service.stop();
      await service.start();
      world.step();
      expect(sight(entries[2]!)).not.toBe(sight(write.mock.calls[3]![0]));
    } finally {
      write.mockRestore();
      await service.stop();
    }
  });

  it.each(['live', 'file'])('checks the %s timeline and replays it without expanding stored history', async source => {
    const world = fixture();
    const service = createRecordingService({ world, inMemoryOnly: true });
    const inspect = vi.spyOn(history, 'inspectRecordedTick');
    try {
      await service.start();
      world.submit('mark', { n: 1 } as never);
      for (let i = 0; i < 8; i++) world.step();
      let bundle = service.bundle({ includeEndSnapshot: true })!;
      if (source === 'file') {
        const reader = createReplayJsonReader('lazy timeline');
        const bytes = new TextEncoder().encode(JSON.stringify(bundle));
        inspect.mockClear();
        reader.push(bytes);
        bundle = reader.finish() as unknown as SessionBundle;
      }
      const originals = inspect.mock.calls.map(([entry]) => entry);
      expect(originals).toHaveLength(8);
      const reads: number[] = [];
      for (const { tick, diff } of originals) {
        const state = diff.state;
        Object.defineProperty(diff, 'state', { enumerable: true, get() { reads.push(tick); return state; } });
      }
      const open = () => SessionReplayer.fromBundle(bundle, {
        worldFactory(snapshot) {
          const fresh = fixture();
          fresh.applySnapshot(snapshot);
          return fresh;
        },
      });
      const session = open();
      expect(reads).toEqual([]);
      expect(session.selfCheck()).toMatchObject({ ok: true, coverage: { complete: true, horizon: { fromTick: 0, toTick: 8 } } });
      expect(reads).toEqual([]);
      const first = bundle.ticks[0]!;
      expect(rows(first)[0]![1].hp).toBe(10);
      expect(rows(first)[0]![1].hp).toBe(10);
      expect(reads).toEqual([1]);
      expect(session.selfCheck({ checkTickDiffs: true }).ok).toBe(true);
      expect(reads).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

      // The header must belong to this diff. Substituting the outer row number
      // would silently accept corrupt input. Edits stay private to the reader.
      Reflect.set(first.diff, 'tick', 17);
      expect(open).toThrow(/disagrees with the diff/);
      expect(originals[0]!.diff.tick).toBe(1);
    } finally {
      inspect.mockRestore();
      await service.stop();
    }
  });

  it('preserves a wrong header, field order and a replaced section even before the first read', () => {
    const changed = JSON.parse('{"tick":3,"diff":{"custom":{"v":1},"tick":12,"state":{"set":{}}}}') as SessionTickEntry;
    const view = history.inspectRecordedTick(changed);
    expect(view.diff.tick).toBe(12);
    expect(Object.keys(view.diff)).toEqual(Object.keys(changed.diff));
    const replacement = { set: { a: 'private' }, removed: [] };
    view.diff.state = replacement;
    expect(view.diff.state).toBe(replacement);
    expect(changed.diff.state.set).toEqual({});
    const copy = structuredClone(view);
    expect(JSON.stringify(copy.diff)).toBe('{"custom":{"v":1},"tick":12,"state":{"set":{"a":"private"},"removed":[]}}');
  });

  it('keeps edits to an inspected tick local, including across live and IndexedDB exports', async () => {
    const world = fixture();
    const service = createRecordingService({ world, databaseName: 'recording-rows-' + crypto.randomUUID() });
    try {
      await service.start();
      world.step();
      world.step();
      const inspected = service.bundle()!;
      const expected = JSON.stringify(inspected.ticks);
      const first = inspected.ticks[0]!;
      rows(first)[0]![1].hp = 0;
      sight(first).push(3);
      expect(rows(first)[0]![1].hp).toBe(0);
      expect(rows(inspected.ticks[1]!)[0]![1].hp).toBe(10);
      expect(sight(inspected.ticks[1]!)).toEqual([0, 1]);
      expect(JSON.stringify(service.bundle()!.ticks)).toBe(expected);
      const live = JSON.parse(await (await service.exportBundle()).text()) as { ticks: unknown[] };
      expect(JSON.stringify(live.ticks)).toBe(expected);
      await service.stop();
      const prior = JSON.parse(await (await service.exportPriorSession(inspected.metadata.sessionId)).text()) as { ticks: unknown[] };
      expect(JSON.stringify(prior.ticks)).toBe(expected);
    } finally {
      await service.stop();
    }
  });
});
