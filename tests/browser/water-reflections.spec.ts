import { expect, test } from '@playwright/test';
import { build } from 'vite';

import type { drawReflections } from './helpers/drawReflections';

test('clips reflected geometry at the current fog boundary and replays it after resizing the camera', async ({ page }) => {
  const bundle = await build({
    configFile: false, logLevel: 'error', publicDir: false,
    build: {
      write: false, minify: false, target: 'esnext',
      lib: { entry: 'tests/browser/helpers/drawReflections.ts', name: 'probe', formats: ['iife'] },
    },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!('output' in result) || result.output[0].type !== 'chunk') throw new Error('Missing wake test bundle');
  const [script] = result.output;
  await page.addScriptTag({ content: script.code });
  const frames = await page.evaluate(() =>
    (window as Window & typeof globalThis & { probe: { drawReflections: typeof drawReflections } }).probe.drawReflections(),
  );
  expect(frames).toHaveLength(2);
  for (const frame of frames) {
    expect(frame.calls).toEqual([1, 2, 1]);
    expect(frame.front).toBeGreaterThan(120);
    expect(frame.back).toBeGreaterThan(90);
    expect(frame.fog).toBe(0);
    expect(frame.visible).toBeGreaterThan(90);
    expect(frame.rewound).toBe(0);
    expect(frame.cleared).toBe(0);
  }
});
