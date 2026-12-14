import { expect, test } from '@playwright/test';
import { build } from 'vite';

import type { drawWakes } from './helpers/drawWakes';

test('draws moving foam behind the stern and clips it exactly at the last visible water tile', async ({ page }) => {
  const bundle = await build({
    configFile: false, logLevel: 'error', publicDir: false,
    build: {
      write: false, minify: false, target: 'esnext',
      lib: { entry: 'tests/browser/helpers/drawWakes.ts', name: 'probe', formats: ['iife'] },
    },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!('output' in result) || result.output[0].type !== 'chunk') throw new Error('Missing wake test bundle');
  const [script] = result.output;
  await page.addScriptTag({ content: script.code });
  const frames = await page.evaluate(() =>
    (window as Window & typeof globalThis & { probe: { drawWakes: typeof drawWakes } }).probe.drawWakes(),
  );
  expect(frames).toHaveLength(8);
  for (const frame of frames) {
    expect(frame.calls).toBe(1);
    expect(frame.dimmed).toBeGreaterThan(10);
    expect(frame.center).toBeGreaterThan(100);
    expect(frame.trail).toBeGreaterThan(12);
    expect(frame.hidden).toBe(0);
    expect(frame.changed).toBe(0);
    expect(frame.shifted).toBe(0);
  }
});
