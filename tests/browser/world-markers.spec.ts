import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

import * as game from './helpers/gameTestHelpers';

// On a paused frame only the selected worker's meter and foot mark should change on the world canvas.
// The HUD lives outside that canvas. Find the two marks from the image, independent of their tint,
// the worker's clothing, camera clamp, fine-grid position or the shape of the selected model.
function measure(first: string, second: string, cssWidth: number) {
  const decode = (src: string) => PNG.sync.read(Buffer.from(src.split(',')[1]!, 'base64'));
  const base = decode(first);
  const shot = decode(second);
  const { width, height } = shot;
  expect([width, height]).toEqual([base.width, base.height]);
  const scale = width / cssWidth;
  const rows: Array<{ y: number; left: number; right: number; count: number }> = [];
  for (let y = 0; y < height; y++) {
    let left = width, right = -1, count = 0;
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) * 4;
      if (Math.max(
        Math.abs(shot.data[i]! - base.data[i]!),
        Math.abs(shot.data[i + 1]! - base.data[i + 1]!),
        Math.abs(shot.data[i + 2]! - base.data[i + 2]!),
      ) < 34) continue;
      left = Math.min(x, left);
      right = x;
      count++;
    }
    if (count >= 2) rows.push({ y, left, right, count });
  }
  let split = 0, gap = 0;
  for (let i = 1; i < rows.length; i++) {
    const delta = rows[i]!.y - rows[i - 1]!.y;
    if (delta > gap) {
      gap = delta;
      split = i;
    }
  }
  expect(gap / scale, 'there is air between the meter and the feet').toBeGreaterThan(4);
  const bounds = (part: typeof rows) => {
    const w = Math.max(...part.map(row => row.right)) - Math.min(...part.map(row => row.left)) + 1;
    return {
      width: w / scale,
      height: (part.at(-1)!.y - part[0]!.y + 1) / scale,
      areaPerWidth: part.reduce((n, row) => n + row.count, 0) / (scale * w),
    };
  };
  return { meter: bounds(rows.slice(0, split)), ring: bounds(rows.slice(split)) };
}

test('keeps a thin foot mark and readable horizontal meter from overview to close inspection', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'fu3-palisade-wall-fixture');
  const capture = async () => {
    await game.waitForRenderedFrames(page, 2);
    return page.evaluate(() => window.__AOE2_TEST__!.captureWorldFrame().dataUrl);
  };
  const results = [];
  for (const zoom of [0.7, 1.35, 2.4]) {
    await page.evaluate(z => {
      const api = window.__AOE2_TEST__!;
      api.clearSelection();
      api.setCameraZoom(z);
      api.centerCameraOnWorldPosition(12, 12);
    }, zoom);
    const base = await capture();
    expect(await page.evaluate(() => window.__AOE2_TEST__!.selectEntityAtCell(12, 12))).toBe(true);
    const selected = await capture();
    const cssWidth = await page.locator('.voxel-world-canvas').evaluate(el => el.getBoundingClientRect().width);
    results.push({ zoom, ...measure(base, selected, cssWidth) });
  }
  for (const { zoom, meter, ring } of results) {
    const label = JSON.stringify({ zoom, meter, ring });
    expect(meter.height, label).toBeGreaterThanOrEqual(3);
    expect(meter.height, label).toBeLessThanOrEqual(7);
    expect(meter.width, label).toBeGreaterThanOrEqual(14);
    expect(meter.width, label).toBeLessThanOrEqual(36);
    expect(ring.areaPerWidth, label).toBeGreaterThan(2);
    expect(ring.areaPerWidth, label).toBeLessThan(10);
    expect(ring.width / zoom, label).toBeGreaterThan(28);
    expect(ring.height / ring.width, label).toBeGreaterThan(.4);
    expect(ring.height / ring.width, label).toBeLessThan(.64);
  }
});

for (const [zoom, left, top, right, bottom] of [[1.52, 427, 244, 739, 452], [2.4, 858, 476, 362, 202]] as const) {
  test(`shows the whole drag boundary above the hall at ${zoom}x without hiding roof detail`, async ({ page }) => {
    // Keep the full-size view. Read back the rectangle with a margin around all four edges.
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    await page.evaluate(z => {
      window.__AOE2_TEST__!.clearSelection();
      window.__AOE2_TEST__!.setCameraZoom(z);
    }, zoom);
    await game.waitForRenderedFrames(page, 2);
    const clip = {
      x: Math.min(left, right) - 12, y: Math.min(top, bottom) - 12,
      width: Math.abs(right - left) + 24, height: Math.abs(bottom - top) + 24,
    };
    const capture = async () => PNG.sync.read(await page.screenshot({ scale: 'css', clip }));
    const still = await capture();
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move(right, bottom);
    await game.waitForRenderedFrames(page, 2);
    const drag = await capture();
    const diff = (x: number, y: number) => {
      const i = (x - clip.x + drag.width * (y - clip.y)) * 4;
      return Math.max(...[0, 1, 2].map(n => Math.abs(drag.data[i + n]! - still.data[i + n]!)));
    };
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    // Sample the vertical borders below the horse’s preview ring (also cyan).
    const stripes = [
      (d: number) => diff(cx, top + d), (d: number) => diff(cx, bottom + d),
      (d: number) => diff(left + d, cy + 40), (d: number) => diff(right + d, cy + 40),
    ];
    for (const sample of stripes) {
      const changes = Array.from({ length: 12 }, (_, i) => sample(i - 6));
      const label = JSON.stringify({ zoom, changes });
      expect(Math.max(sample(-1), sample(0)), label).toBeGreaterThan(38);
      expect(changes.filter(d => d > 38).length, label).toBeLessThanOrEqual(4);
    }
    expect(diff(cx, cy), 'subtle tint inside the box').toBeGreaterThan(2);
    expect(diff(cx, cy)).toBeLessThan(28);
    await page.mouse.up();
  });
}

// At full zoom the meter has a 32 CSS pixel track and a one pixel rim.
// Center on a lone, stationary Berserk, then find the solid part of the
// brightest matching line in the grass above him. The test never asks the
// renderer where it says it put the bar.
test('health refills from the left, with a visible change at both thresholds', async ({ page }) => {
  // Three 1280x800 screenshots at 2.4x close zoom plus 960 ticks measured 20.7s on CI SwiftShader (run 49389545753).
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'vikings-regeneration-fixture');
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.setCameraZoom(2.4);
    api.centerCameraOnWorldPosition(24.5, 16.5);
  });
  const colors = [
    (r: number, g: number, b: number) => r > 219 && g < 135 && b < 120,
    (r: number, g: number, b: number) => r > 225 && g > 166 && b < 120,
    (r: number, g: number, b: number) => r < 170 && g > 195 && b > 142,
  ];
  let startX: number | undefined;
  for (const [step, matches] of colors.entries()) {
    if (step > 0) await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(480, 100); });
    await game.waitForRenderedFrames(page, 2);
    const state = await game.getEntityHealthBarState(page, 1, 'unit', 'berserk');
    expect(state?.currentHp).toBeCloseTo(10 + step * 16, 0);
    const image = PNG.sync.read(await page.screenshot({ scale: 'css' }));
    let length = 0, left = -1;
    for (let y = 270; y < 366; y++) {
      let run = 0;
      for (let x = 560; x < 720; x++) {
        const i = 4 * (y * image.width + x);
        run = matches(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!) ? run + 1 : 0;
        if (run > length) {
          length = run;
          left = x - run + 1;
        }
      }
    }
    startX ??= left;
    expect(Math.abs(left - startX)).toBeLessThanOrEqual(1);
    expect(Math.abs(length - state!.fillRatio * 32)).toBeLessThan(2);
  }
});

// The full 30/900 HP fraction is less than one CSS pixel at this zoom.
// Find the red sliver followed by the dark track, even as the smoke passes.
test('a damaged roof on a paused start never covers its last sliver of health', async ({ page }) => {
  // Four 1280x800 screenshots across four tick states measured 26.0s on Azure westus2 SwiftShader (CI run 49399211563).
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'repair-fixture');
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.clearSelection();
    api.setCameraZoom(0.7);
    api.centerCameraOnWorldPosition(15, 15);
  });
  for (const ticks of [0, 1, 7, 4]) {
    if (ticks) await page.evaluate(n => { window.__AOE2_TEST__!.stepTicks(n, 100); }, ticks);
    await game.waitForRenderedFrames(page, 2);
    expect(await page.evaluate(() => window.__AOE2_TEST__!.getWorldRendererState().models.fires)).toBe(2);
    expect(await game.getEntityHealthBarState(page, 1, 'building', 'house')).toMatchObject({ currentHp: 30, maxHp: 900 });
    const frame = PNG.sync.read(await page.screenshot({ scale: 'css' }));
    let visible = false;
    for (let y = 276; y < 318; y++) {
      for (let x = 613; x < 640; x++) {
        const offset = (x + y * frame.width) * 4;
        const bytes = frame.data;
        if (bytes[offset]! < 190 || bytes[offset + 1]! > 126 || bytes[offset + 2]! > 125) continue;
        let ink = 0;
        for (let dx = 2; dx < 24; dx++) {
          const i = offset + dx * 4;
          if (bytes[i]! < 38 && bytes[i + 1]! < 54 && bytes[i + 2]! < 56) ink++;
        }
        if (ink >= 18) visible = true;
      }
    }
    expect(visible, 'last health sliver after advancing ' + ticks + ' ticks').toBe(true);
  }
});
