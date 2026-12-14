import { expect, test } from '@playwright/test';
import { build } from 'vite';

import type { drawRoot } from './helpers/drawRoot';
import type { drawFloor } from './helpers/drawFloor';

test('forest litter blends into grass on known ground in both terrain modes', async ({ page }) => {
  const bundle = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: {
      write: false,
      minify: false,
      target: 'esnext',
      lib: { entry: 'tests/browser/helpers/drawFloor.ts', name: 'probe', formats: ['iife'] },
    },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!('output' in result) || result.output[0].type !== 'chunk') throw new Error('Missing forest-floor test bundle');
  const [script] = result.output;
  await page.addScriptTag({ content: script.code });
  const [lit, edge, revealed, light, shortEdge, restored] = await page.evaluate(() =>
    (window as Window & typeof globalThis & { probe: { drawRoot: typeof drawRoot } }).probe.drawRoot(),
  );
  expect(lit[0]).toBeGreaterThan(1000);
  expect(lit[1]).toBeGreaterThan(1000);
  expect(edge[0] / lit[0]).toBeLessThan(0.8);
  expect(edge[1]).toEqual(lit[1]);
  expect(revealed).toEqual(lit);
  expect(light).toEqual(lit);
  expect(shortEdge[0]).toBeGreaterThan(edge[0]);
  expect(shortEdge[0]).toBeLessThan(light[0]);
  expect(shortEdge[1]).toBe(light[1]);
  expect(restored).toEqual(light);
  const frames = await page.evaluate(() =>
    (window as Window & typeof globalThis & { probe: { drawFloor: typeof drawFloor } }).probe.drawFloor(),
  );
  for (const { tier, profile, rim, visible, paused, breeze, rewind } of frames) {
    expect(paused).toBe(0);
    expect(rewind).toBe(0);
    if (tier === 'blend') {
      expect(visible).toBeGreaterThan(100);
      expect(breeze).toBeGreaterThan(10);
    } else {
      expect(visible).toBe(0);
      expect(breeze).toBe(0);
    }
    const meadow = profile[6];
    const interior = profile[18];
    // Allow the texture to vary while preserving a legible patch of woods
    // without an abrupt drop where forest coverage overtakes grass.
    const step = Math.max(...profile.slice(1).map((level, i) => Math.abs(level - profile[i])));
    expect(rim, tier + ' unexplored boundary').toBeLessThanOrEqual(2);
    expect(meadow, tier + ' meadow').toBeGreaterThan(80);
    expect(interior / meadow, tier + ' woodland contrast').toBeGreaterThan(0.65);
    expect(interior / meadow, tier + ' forest distinct from turf').toBeLessThan(0.88);
    expect(step, tier + ' forest edge ' + profile.join(',')).toBeLessThanOrEqual(10);
  }
});
