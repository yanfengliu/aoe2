import { expect, it } from 'vitest';

import { captureSequence, frameSequence } from '../../scripts/captureSequence.mjs';

function camera() {
  const files: string[] = [];
  const deltas: number[] = [];
  let elapsed = 0;
  const page = {
    async screenshot(options: { path: string }) { files.push(options.path); },
    async evaluate(_: unknown, delta: number) {
      deltas.push(delta);
      const tick = 9 + Math.floor(elapsed / 100);
      elapsed += delta;
      const after = 9 + Math.floor(elapsed / 100);
      return { tick, after, ticksAdvanced: after - tick, refusedBecause: null as string | null };
    },
  };
  return { page, files, deltas };
}

it('keeps the original still by default and samples the next frames at exact game times', async () => {
  const { page, files, deltas } = camera();
  await captureSequence(page, 'a.png', frameSequence({}));
  expect(files).toEqual(['a.png']);
  expect(deltas).toEqual([]);
  await captureSequence(page, 'some.png/b.png', frameSequence({ FRAMES: '4', FRAME_MS: '40' }));
  expect(files.slice(1)).toEqual(['some.png/b.png', 'some.png/b-001.png', 'some.png/b-002.png', 'some.png/b-003.png']);
  expect(deltas).toEqual([40, 40, 40]);
});

it.each(['', '0', '-6', '1.1', '1e2', '1000'])('rejects an invalid frame count or interval %s', value => {
  expect(() => frameSequence({ FRAMES: value })).toThrow(/FRAMES/);
  expect(() => frameSequence({ FRAMES: '2', FRAME_MS: value })).toThrow(/FRAME_MS/);
});

it('samples the last live tick only when the finished view was requested', async () => {
  const { page, files } = camera();
  page.evaluate = async () => ({ tick: 1, after: 1, ticksAdvanced: 0, refusedBecause: 'match-over' });
  await captureSequence(page, 'end.png', frameSequence({ FRAMES: '3', FINISH_MS: '0' }));
  expect(files).toHaveLength(3);
  await expect(captureSequence(page, 'play.png', frameSequence({ FRAMES: '2' }))).rejects.toThrow(/match-over/);
  expect(files.at(-1)).toBe('play.png');
});

it.each([
  [0, 0, 'halted'], [0, 0, 'paused'], [0, 1, null], [0, 0, null], [1, 2, null], [1, 1, 'match-over'],
] as const)('refuses a false advance of %s to %s with %s', async (ticksAdvanced, after, refusedBecause) => {
  const { page, files } = camera();
  page.evaluate = async () => ({ tick: 0, after, ticksAdvanced, refusedBecause });
  await expect(captureSequence(page, 'still.png', frameSequence({ FRAMES: '3' }))).rejects.toThrow(/Frame 1/);
  expect(files).toEqual(['still.png']);
});

it('catches a tick that escaped between screenshots', async () => {
  const { page, files } = camera();
  page.evaluate = async () => ({ tick: 0, after: 1, ticksAdvanced: 1, refusedBecause: null });
  await expect(captureSequence(page, 'tick.png', frameSequence({ FRAMES: '3' }))).rejects.toThrow(/Frame 2/);
  expect(files).toHaveLength(2);
});
