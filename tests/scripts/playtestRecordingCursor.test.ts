import { expect, it, vi } from 'vitest';
import { World } from 'civ-engine';
import { makePlaywrightHost } from '../../scripts/playtest-llm-host.mjs';
import { createRecordingService } from '../../src/game/recording/RecordingService';

interface Cursor {
  entries: [string, unknown][];
  maxChars: number;
}

it('releases inspected ticks as the playtest export crosses each transport boundary', async () => {
  const world = new World({ gridWidth: 4, gridHeight: 4, tps: 10 });
  const service = createRecordingService({ world, inMemoryOnly: true });
  await service.start();
  const hostWindow: {
    __AOE2_TEST__: { agent: { getRecorderBundle: typeof service.bundle } };
    __AOE2_PLAYTEST_EXPORT__?: Cursor;
  } = { __AOE2_TEST__: { agent: { getRecorderBundle: service.bundle } } };
  vi.stubGlobal('window', hostWindow);
  try {
    for (let i = 0; i < 3; i++) world.step();
    const expected = JSON.stringify(service.bundle());
    const retained: number[] = [];
    const host = await makePlaywrightHost({
      evaluate: async (fn: (arg?: number) => { key?: string } | undefined, arg?: number) => {
        const result = fn(arg);
        const cursor = hostWindow.__AOE2_PLAYTEST_EXPORT__;
        if (cursor) {
          cursor.maxChars = 1; // One tick per piece without a multi-megabyte fixture.
          if (result?.key === 'ticks') {
            const ticks = cursor.entries.find(([key]) => key === 'ticks')![1] as unknown[];
            retained.push(ticks.filter(Boolean).length);
          }
        }
        return result;
      },
    });
    expect(JSON.stringify(await host.exportBundle())).toBe(expected);
    expect(hostWindow.__AOE2_PLAYTEST_EXPORT__).toBeUndefined();
    expect(JSON.stringify(service.bundle())).toBe(expected);
    expect(retained).toEqual([2, 1, 0]);
  } finally {
    vi.unstubAllGlobals();
    await service.stop();
  }
});
