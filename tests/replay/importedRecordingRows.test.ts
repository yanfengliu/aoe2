import { World, type SessionTickEntry } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';

import { BUNDLE_READ_BYTES } from '../../src/game/recording/bundleJson';
import * as tickRows from '../../src/game/recording/recordedRows';
import { createRecordingService } from '../../src/game/recording/RecordingService';
import { readSessionBundleFile } from '../../src/game/replay/parseSessionBundleFile';

const slot = 'aoe2.combatStates';
const rows = (entry: SessionTickEntry) => entry.diff.state.set[slot] as [number, { hp: number }][];

async function input() {
  const world = new World({ gridWidth: 4, gridHeight: 4, tps: 10, positionKey: 'position' });
  world.registerSystem({
    name: 'army', phase: 'output',
    execute: () => world.setState(slot, [[2, { hp: 20 }], [3, { hp: 20 - world.tick }]]),
  });
  const recording = createRecordingService({ world, inMemoryOnly: true });
  await recording.start();
  try {
    for (let i = 0; i < 3; i++) world.step();
    const bundle = JSON.parse(await (await recording.exportBundle()).text());
    bundle.metadata.sourceLabel = 'x'.repeat(BUNDLE_READ_BYTES);
    return bundle;
  } finally {
    await recording.stop();
  }
}

describe('streamed replay files', () => {
  it('shares unchanged rows during import, then gives the caller private writable ticks', async () => {
    const data = await input();
    const expected = JSON.stringify(data);
    const sink = vi.spyOn(tickRows, 'inspectRecordedTick');
    try {
      const result = await readSessionBundleFile(new Blob([expected]));
      if (!result?.ok) throw new Error('valid recording did not load');
      const ticks = result.bundle.ticks;
      const stored = sink.mock.calls.map(([entry]) => entry);
      expect(stored).toHaveLength(3);
      expect(rows(stored[0]!)[0]).toBe(rows(stored[1]!)[0]);
      expect(rows(stored[1]!)[1]).not.toBe(rows(stored[2]!)[1]);
      expect(JSON.stringify(result.bundle)).toBe(expected);
      rows(ticks[0]!)[0]![1].hp = 2;
      expect(rows(ticks[0]!)[0]![1].hp).toBe(2);
      expect(rows(ticks[1]!)[0]![1].hp).toBe(20);
      expect(rows(stored[0]!)[0]![1].hp).toBe(20);
      // JavaScript tools may replace a whole diff, including with a missing value.
      for (const replacement of [undefined, null, { custom: true }]) {
        Reflect.set(ticks[2]!, 'diff', replacement);
        expect(ticks[2]!.diff).toBe(replacement);
      }
      expect(rows(stored[2]!)[0]![1].hp).toBe(20);
    } finally {
      sink.mockRestore();
    }
  });

  it('leaves unusual or deeply nested values to the original JSON and replay checks', async () => {
    const data = await input();
    data.ticks[0].diff.state.set = null;
    data.ticks[1].diff = [1, 2];
    data.ticks[2].diff.state.set[slot] = 'NESTED_ROWS';
    const nested = '['.repeat(9000) + '7' + ']'.repeat(9000);
    const file = new Blob([JSON.stringify(data).replace('"NESTED_ROWS"', nested)]);
    const result = await readSessionBundleFile(file);
    if (!result?.ok) throw new Error('a timing-only reader should not need the diff shape');
    expect(result.bundle.ticks[0]!.diff.state.set).toBeNull();
    expect(result.bundle.ticks[1]!.diff).toEqual([1, 2]);
    let rows: unknown = result.bundle.ticks[2]!.diff.state.set[slot];
    for (let i = 0; i < 9000 && Array.isArray(rows); i++) rows = rows[0];
    expect(rows).toBe(7);
  });
});
