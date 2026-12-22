import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';
import { median } from './helpers/deGroundRim';

// The three targets stand on the last cell the opposing gunner can
// see. Sample the ground a quarter tile in front of their feet.
test('a target at the limit of sight still has ground under it', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await game.waitForPausedBootWithSeed(page, 'projectile-look-showcase-fixture');
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.centerCameraOnWorldPosition(27, 17);
    api.setCameraZoom(2.2);
    api.stepTicks(5, 100);
    api.getSnapshot();
  });
  await game.waitForRenderedFrames(page, 2);
  const samples = await page.evaluate(async () => {
    const api = window.__AOE2_TEST__!;
    const frame = api.getRenderState().frame!;
    const image = new Image();
    image.src = api.captureWorldFrame().dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const rect = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
    const scale = image.width / rect.width;
    return [[27, 15], [28, 20], [28, 24]].map(([x, y]) => {
      const base = api.worldToScreen(x, y);
      const dx = api.worldToScreen(x + 1, y);
      const dy = api.worldToScreen(x, y + 1);
      const read = (u: number, v: number) => {
        const px = Math.round((base.x + (dx.x - base.x) * u + (dy.x - base.x) * v - rect.left) * scale);
        const py = Math.round((base.y + (dx.y - base.y) * u + (dy.y - base.y) * v - rect.top) * scale);
        const p = 4 * (px + py * image.width);
        return Math.round(0.2126 * pixels[p]! + 0.7152 * pixels[p + 1]! + 0.0722 * pixels[p + 2]!);
      };
      const key = y * frame.mapWidth + x;
      return { base, visible: frame.visibleCells.includes(key), known: frame.exploredCells.includes(key),
        edge: [0.13, 0.2, 0.27].flatMap(a => [read(a, 0.15), read(0.15, a)]),
        centre: read(0, 0), ahead: read(0.62, 0.25) };
    });
  });
  for (const s of samples) {
    expect(s.visible && s.known, JSON.stringify(samples)).toBe(true);
    expect(median(s.edge), JSON.stringify(samples)).toBeGreaterThan(13);
    expect(s.ahead).toBeLessThanOrEqual(2);
  }
});
