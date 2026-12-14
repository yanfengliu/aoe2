import { expect, test } from '@playwright/test';
import { build } from 'vite';

import type { drawSelection } from './helpers/drawSelection';

test('shows unbroken rings under shadows and clips them at a solid wall', async ({ page }) => {
  const bundle = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: {
      write: false,
      minify: false,
      target: 'esnext',
      lib: { entry: 'tests/browser/helpers/drawSelection.ts', name: 'probe', formats: ['iife'] },
    },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!('output' in result) || result.output[0].type !== 'chunk') throw new Error('Missing selection test bundle');
  const [script] = result.output;
  await page.addScriptTag({ content: script.code });
  const frames = await page.evaluate(() =>
    (window as Window & typeof globalThis & { probe: { drawSelection: typeof drawSelection } }).probe.drawSelection(),
  );
  const [clear, shaded, behindWall, preview, previewWall] = frames;
  expect(clear.gold).toBe(128);
  expect(shaded.pieces).toBeGreaterThan(200);
  expect(shaded.gold).toBe(clear.gold);
  expect(behindWall.gold).toBeGreaterThan(clear.gold * 0.4);
  expect(behindWall.gold).toBeLessThan(clear.gold * 0.6);
  expect(preview.blue).toBe(128);
  expect(preview.gold).toBe(0);
  expect(previewWall.blue).toBeGreaterThan(preview.blue * 0.4);
  expect(previewWall.blue).toBeLessThan(preview.blue * 0.6);
});
