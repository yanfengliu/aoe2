import { expect, test, type Page } from '@playwright/test';

import { waitForLightPausedBoot } from './helpers/lightPausedBoot';

// On a CPU rasteriser the game must draw the cheaper ground, in the
// actual opening view. Compare both tiers at the same zoom on the same
// page. Reload to compile each tier, alternating which one runs first.
// Fence the timed callback with pixel reads. Measuring the host callback
// alone misses nearly all of the texture sampling cost on SwiftShader.
// One lower quartile per visit and a median of paired ratios keep a
// transient background load from deciding the result.
test.use({ launchOptions: { args: ['--use-angle=swiftshader'] } });

const ROUNDS = 5;
const FRAMES = 8;
const WARM = 2;

interface FrameCostProbe {
  measuring: boolean;
  costs: number[];
}

/** Wraps every animation-frame callback, before the game boots, so a world frame is timed on its own. */
async function installFrameCostProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe: FrameCostProbe = { measuring: false, costs: [] };
    (window as unknown as { __frameCostProbe: FrameCostProbe }).__frameCostProbe = probe;
    const request = window.requestAnimationFrame.bind(window);
    const pixel = new Uint8Array(4);
    window.requestAnimationFrame = (callback) => request((time) => {
      const canvas = probe.measuring ? document.querySelector<HTMLCanvasElement>('.voxel-world-canvas') : null;
      const gl = canvas?.getContext('webgl2');
      const api = window.__AOE2_TEST__;
      if (!gl || !api) {
        callback(time);
        return;
      }
      // Request a real redraw of this paused picture outside the timed
      // interval. Count only callbacks that actually draw the world.
      api.requestWorldFrame();
      const drawnBefore = api.getWorldRendererState().framesDrawn;
      // The world canvas's own framebuffer is bound between frames, so neither read disturbs what Three binds.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const start = performance.now();
      callback(time);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const cost = performance.now() - start;
      if (api.getWorldRendererState().framesDrawn !== drawnBefore) probe.costs.push(cost);
    });
  });
}

/** The next `count` world frames' costs, in milliseconds. */
async function frameCosts(page: Page, count: number): Promise<number[]> {
  return page.evaluate(async (wanted) => {
    const probe = (window as unknown as { __frameCostProbe: FrameCostProbe }).__frameCostProbe;
    probe.costs = [];
    probe.measuring = true;
    const deadline = performance.now() + 60_000;
    while (probe.costs.length < wanted && performance.now() < deadline) {
      await new Promise((resolve) => { setTimeout(resolve, 20); });
    }
    probe.measuring = false;
    return probe.costs.slice(0, wanted);
  }, count);
}

/** Median luma of the world canvas at up to 200 visible cell centres: lit ground, or not. */
async function visibleGroundLuma(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const api = window.__AOE2_TEST__!;
    const frame = api.getRenderState().frame!;
    const capture = api.captureWorldFrame();
    const image = new Image();
    image.src = capture.dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const rect = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
    const scale = image.width / rect.width;
    const lumas: number[] = [];
    for (const index of frame.visibleCells.slice(0, 200)) {
      const point = api.worldToScreen(index % frame.mapWidth, Math.floor(index / frame.mapWidth));
      const x = Math.round((point.x - rect.left) * scale);
      const y = Math.round((point.y - rect.top) * scale);
      if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
      const [r, g, b] = context.getImageData(x, y, 1, 1).data;
      lumas.push(0.2126 * r! + 0.7152 * g! + 0.0722 * b!);
    }
    lumas.sort((a, b) => a - b);
    return lumas[Math.floor(lumas.length / 2)] ?? 0;
  });
}

function lowerQuartile(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 4)]!;
}

async function timeGround(page: Page, tier: 'single-sample' | 'blend', checkLuma: boolean): Promise<number> {
  // An override exercises the hardware path. The software path always
  // goes through normal runtime detection, even after a previous visit.
  if (page.url() !== 'about:blank') {
    await page.evaluate(blend => {
      if (blend) localStorage.setItem('aoe2:de-ground-tier', 'blend');
      else localStorage.removeItem('aoe2:de-ground-tier');
    }, tier === 'blend');
    await page.goto('about:blank');
  }
  await waitForLightPausedBoot(page, 'aoe2-prototype');
  await page.addStyleTag({ content: '* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }' });
  await frameCosts(page, WARM);
  const costs = await frameCosts(page, FRAMES);
  expect(costs.length, `timed frames with ${tier}`).toBe(FRAMES);
  const state = await page.evaluate(() => window.__AOE2_TEST__!.getWorldRendererState());
  expect(state.rasteriser).toMatch(/SwiftShader/);
  expect(state.groundTier).toBe(tier);
  expect(state.ground).toBe('textured');
  expect(state.metrics.chunks).toBe(0);
  if (checkLuma) expect(await visibleGroundLuma(page), 'median brightness of visible ground').toBeGreaterThan(40);
  return lowerQuartile(costs);
}

test('software ground costs no more than the full surface blend on SwiftShader', async ({ page }) => {
  // Ten full SwiftShader page reloads + 100 fenced frames (50 full-blend) measured 133.7s on Azure westus2 (CI run 49399211563).
  test.setTimeout(240_000);
  await installFrameCostProbe(page);
  const ratios: number[] = [];
  const samples: string[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const [first, second] = round % 2 === 0
      ? ['single-sample', 'blend'] as const
      : ['blend', 'single-sample'] as const;
    const a = await timeGround(page, first, round === 0);
    const b = await timeGround(page, second, round === 0);
    const [single, blend] = first === 'single-sample' ? [a, b] : [b, a];
    samples.push(`${single.toFixed(1)}/${blend.toFixed(1)}`);
    ratios.push(single / blend);
  }
  ratios.sort((a, b) => a - b);
  const median = ratios[Math.floor(ratios.length / 2)]!;
  console.log(`[frame cost] single-sample / blend ${median.toFixed(3)} (paired ms ${samples.join(', ')})`);
  expect(median, 'CPU time with the automatic ground tier compared to the full blend').toBeLessThanOrEqual(1);
});
