import 'fake-indexeddb/auto';
import { MemorySink, World, type SessionTickEntry } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';

import { createRecordingService } from '../../src/game/recording/RecordingService';
import { createReplayJsonReader } from '../../src/game/recording/replayJsonReader';

function opening() {
  const world = new World({ gridWidth: 20, gridHeight: 20, tps: 10 });
  world.registerComponent('gatherer');
  world.registerComponent('unitTransform');
  const ids = Array.from({ length: 16 }, () => world.createEntity());
  world.registerSystem({
    name: 'workers', phase: 'output',
    execute() {
      const t = world.tick;
      for (const id of t % 2 ? ids.slice().reverse() : ids) {
        if (id === ids[1] && t === 2) {
          world.removeComponent(id, 'gatherer');
          continue;
        }
        const work = { task: 'gathering', carriedAmount: id, gatherProgressTicks: t * 3 };
        world.setComponent(id, 'gatherer', id === ids[0] && t === 3
          ? { ...work, creditTenThousandths: { food: 315 } }
          : id === ids[2] && t === 3
            ? { gatherProgressTicks: t * 3, task: 'gathering', carriedAmount: id }
            : work);
        world.setComponent(id, 'unitTransform', {
          fineX: id * 3 + t, fineY: 6 - t, trafficAttemptTick: 10000 + t,
          occupancySlotX: 0.75, trafficIntentKey: id === ids[3] && t === 2 ? 'move' : 'work',
          ...(id === ids[4] && t === 4 ? { moveCarryHundredths: 0 } : {}),
        });
      }
      world.setState('aoe2.productionQueues', [[3, [{ unit: 'villager' }]], [7, [{ left: 50 - t }]]]);
    },
  });
  return world;
}

function read(ticks: unknown[]): SessionTickEntry[] {
  const bytes = new TextEncoder().encode(JSON.stringify({ ticks }));
  const reader = createReplayJsonReader('component rows');
  for (let i = 0; i < bytes.length; i += 71) reader.push(bytes.subarray(i, i + 71));
  return reader.finish().ticks as SessionTickEntry[];
}

describe('large groups of workers and movers in recordings', () => {
  it('materializes shared rows on demand and keeps exact order and values across both sinks', async () => {
    const world = opening();
    const service = createRecordingService({ world, databaseName: 'workers-' + crypto.randomUUID() });
    const write = vi.spyOn(MemorySink.prototype, 'writeTick');
    try {
      await service.start();
      const diffs: string[] = [];
      for (let i = 0; i < 6; i++) {
        world.step();
        diffs.push(JSON.stringify(world.getDiff()));
      }

      const raw = write.mock.calls.map(([entry]) => entry);
      expect(raw).toHaveLength(6);
      // The private sink must avoid keeping a full second table of objects
      // as well as its compact form. The public copy is ordinary mutable JSON.
      for (const key of ['gatherer', 'unitTransform']) {
        const column = raw[2]!.diff.components[key]!;
        expect(Object.getOwnPropertyDescriptor(column, 'set')?.get, key).toBeTypeOf('function');
      }
      const queue = (t: number) => (raw[t]!.diff.state.set['aoe2.productionQueues'] as unknown[])[0];
      expect(queue(1)).toBe(queue(0));
      expect(raw.map(row => JSON.stringify(row.diff))).toEqual(diffs);
      const bundle = service.bundle()!;
      const expected = JSON.stringify(bundle.ticks);
      const check = (ticks: SessionTickEntry[]) => {
        expect(ticks.map(row => JSON.stringify(row.diff))).toEqual(diffs);
        expect(JSON.stringify(ticks)).toBe(expected);
        const diff = ticks[2]!.diff;
        diff.components.gatherer!.set[0]![1] = { task: 'idle' };
        diff.components.unitTransform!.set.length = 0;
        expect(ticks[2]!.diff.components.unitTransform!.set).toHaveLength(0);
        expect(JSON.stringify(ticks[3]!.diff)).toBe(diffs[3]);
      };
      check(bundle.ticks);
      const live = JSON.parse(await (await service.exportBundle()).text());
      check(read(live.ticks));
      expect(JSON.stringify(live.ticks)).toBe(expected);
      await service.stop();
      const id = bundle.metadata.sessionId;
      check((await service.loadPriorSessionBundle(id)).ticks);
      const prior = JSON.parse(await (await service.exportPriorSession(id)).text());
      expect(JSON.stringify(prior.ticks)).toBe(expected);
    } finally {
      write.mockRestore();
      await service.stop();
    }
  });

  it('keeps the parsed sign of every numeric field and entity ID', () => {
    const set = Array.from({ length: 12 }, (_, id) => [id, { fineX: 0, fineY: 0 }]);
    const row = JSON.stringify({ diff: { components: { unitTransform: { set } }, state: { set: {} } } });
    const signed = row.replace('[[0,', '[[-0,').replace('"fineX":0', '"fineX":-0');
    const reader = createReplayJsonReader('numeric fidelity');
    reader.push(new TextEncoder().encode(`{"ticks":[${row},${signed},${row}]}`));
    const ticks = reader.finish().ticks as SessionTickEntry[];
    const first = ticks.map(entry => entry.diff.components.unitTransform!.set[0]!);
    expect(first.map(([, value]) => (value as { fineX: number }).fineX)).toEqual([0, -0, 0]);
    expect(first.map(([id]) => id)).toEqual([0, -0, 0]);
  });

  it('leaves unfamiliar and partial component columns to the normal bundle validator', () => {
    const rows = Array.from({ length: 12 }, (_, i) => [i, { fineX: i * 3.1, nested: { a: 1 } }]);
    const columns = [rows, [...rows, [17, null]], [...rows, [7]], [...rows, [1, true]], null, 'unknown'];
    const entries = columns.map((set, tick) => ({
      tick, diff: { state: { set: {} }, components: { unitTransform: { set, removed: [] } } },
    }));
    expect(JSON.stringify(read(entries))).toBe(JSON.stringify(entries));
  });
});
