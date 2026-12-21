import { expect, test, type Page } from '@playwright/test';

import { PNG } from 'pngjs';
import * as game from './helpers/gameTestHelpers';

async function waitForPresentedSnapshot(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const metrics = window.__AOE2_TEST__!.getWorldRendererState().metrics;
    return metrics.acceptedRevision !== null
      && metrics.presentedRevision === metrics.acceptedRevision;
  })).toBe(true);
}

async function capture(page: Page) {
  await game.waitForRenderedFrames(page, 2);
  const frame = await page.evaluate(() => window.__AOE2_TEST__!.captureWorldFrame().dataUrl);
  return PNG.sync.read(Buffer.from(frame.split(',')[1]!, 'base64'));
}

test.describe('voxel behind-building unit silhouette', () => {
  test('cues exactly the hidden villager in the owner colour and stays stable under pause', async ({
    page,
  }) => {
    await game.waitForPausedBootWithSeed(page, 'occlusion-showcase-fixture');
    await waitForPresentedSnapshot(page);

    const states = await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      const entities = api.getRenderState().entities;
      const villagers = entities.filter((entity) => (
        entity.kind === 'unit' && entity.entityType === 'villager'
      ));
      const hidden = villagers.find((entity) => Math.floor(entity.x) === 7
        && Math.floor(entity.y) === 7);
      const control = villagers.find((entity) => Math.floor(entity.x) === 3);
      // The ENEMY villager behind the same Town Center. The fixture gained it
      // because it previously spawned only owner-1 units, so every capture of
      // this cue was the friendly colour and the not-yours one — the half that
      // answers "are those mine?" — went unexamined through three iterations.
      const enemyHidden = villagers.find((entity) => Math.floor(entity.x) === 8
        && Math.floor(entity.y) === 7);
      if (!hidden || !control || !enemyHidden) {
        throw new Error('The occlusion fixture must boot a hidden, a control and an ENEMY villager.');
      }
      return {
        hiddenId: hidden.id,
        controlId: control.id,
        enemyHiddenId: enemyHidden.id,
        occluded: api.getOccludedUnitStates(),
        screen: api.worldToScreen(7, 7),
        batches: api.getWorldRendererState().metrics.instanceBatches,
      };
    });

    // BOTH hidden villagers are cued, and the control in the open is not.
    expect(new Set(states.occluded.map((entry) => entry.id)))
      .toEqual(new Set([states.hiddenId, states.enemyHiddenId]));
    expect(states.occluded.map((entry) => entry.id)).not.toContain(states.controlId);
    expect(states.occluded.every((entry) => entry.entityType === 'villager')).toBe(true);
    // The shared scene draws the cue and projected shadows outside the eleven Voxel lanes.
    expect(states.batches).toBe(11);

    // The cue is the owner's silhouette colour, not white — a flat white body
    // read as a ghost standing in FRONT of the building and said nothing about
    // whose unit it was.
    //
    // The colour is described here LITERALLY rather than imported from the
    // constant it renders from: deriving the expectation from the same value
    // the renderer uses makes the two move together, and reverting the tint to
    // white left this green. The claim is "bright and blue-dominant", which a
    // white silhouette fails. "Bright" is a blue channel above 150, which the
    // cue reaches over a blue roof. White or grey cannot clear the required
    // 50-level difference between the blue and red channels.
    const cuePixels = await page.evaluate(async (screen) => {
      const api = window.__AOE2_TEST__!;
      const frame = api.captureWorldFrame();
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => { resolve(); };
        image.onerror = () => { reject(new Error('capture decode failed')); };
        image.src = frame.dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const worldCanvas = document.querySelector('canvas')!;
      const scale = image.width / worldCanvas.clientWidth;
      const width = Math.round(70 * scale);
      const height = Math.round(90 * scale);
      const originX = Math.max(0, Math.round(screen.x * scale) - width / 2);
      const originY = Math.max(0, Math.round(screen.y * scale) - height + Math.round(12 * scale));
      const data = context.getImageData(originX, originY, width, height).data;
      let matches = 0;
      let white = 0;
      for (let index = 0; index < data.length; index += 4) {
        const red = data[index]!;
        const green = data[index + 1]!;
        const blue = data[index + 2]!;
        if (blue > 150 && blue - red > 50 && green > red) matches += 1;
        if (red > 235 && green > 235 && blue > 235) white += 1;
      }
      return { matches, white };
    }, states.screen);

    expect(cuePixels.matches).toBeGreaterThan(20);
    // And the cue is not a white blob any more.
    expect(cuePixels.white).toBeLessThan(cuePixels.matches / 4);

    const stability = await page.evaluate(async () => {
      const api = window.__AOE2_TEST__!;
      const first = JSON.stringify(api.getOccludedUnitStates());
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => { resolve(); });
        });
      });
      const second = JSON.stringify(api.getOccludedUnitStates());
      return { first, second };
    });
    expect(stability.second).toBe(stability.first);
  });
});

test(`a selected villager remains easy to spot through a roof of the same colour`, async ({ page }) => {
  // Four 1280x800 frames at 2.32x close zoom plus two full captures measured 27.2s on Azure westus2 SwiftShader (CI run 49399211563).
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'occlusion-showcase-fixture');
  const { blue, red, width } = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.clearSelection();
    api.setCameraZoom(2.32);
    api.centerCameraOnWorldPosition(9, 9);
    const villagers = api.getRenderState().entities.filter(e => e.entityType === 'villager');
    const canvas = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
    const anchor = (owner: number) => {
      const v = villagers.find(e => e.owner === owner && Math.floor(e.y) === 7)!;
      const point = api.worldToScreen(v.x, v.y);
      return { x: point.x - canvas.left, y: point.y - canvas.top };
    };
    return { blue: anchor(1), red: anchor(2), width: canvas.width };
  });
  const base = await capture(page);
  expect(await page.evaluate(() => window.__AOE2_TEST__!.selectEntityAtCell(7, 7))).toBe(true);
  const chosen = await capture(page);
  const scale = chosen.width / width;
  // Only the selected worker gains a green bar. A roof used to hide
  // the full meter while the blue silhouette stayed visible below it.
  let longest = 0;
  for (let y = 0; y < chosen.height; y++) {
    let run = 0;
    for (let x = Math.max(0, Math.floor((blue.x - 24) * scale)); x < (blue.x + 24) * scale; x++) {
      const i = 4 * (y * chosen.width + x);
      const r = chosen.data[i]!, g = chosen.data[i + 1]!, b = chosen.data[i + 2]!;
      if (g > 155 && g > r * 1.2 && g > b * 1.2 && g - base.data[i + 1]! > 20) {
        longest = Math.max(longest, ++run);
      } else run = 0;
    }
  }
  expect(longest / scale, 'one unbroken health bar above the covered worker').toBeGreaterThan(28);
  let lighter = 0, other = 0, scarlet = 0;
  // Neither a green health meter nor a gold ring can earn a blue pixel.
  // Compare identical covered poses to exclude the blue roof itself.
  for (let x = 0; x < chosen.width; x++) {
    const own = Math.abs(x / scale - blue.x) < 24;
    if (!own && Math.abs(x / scale - red.x) >= 24) continue;
    for (let y = 0; y < chosen.height; y++) {
      const i = 4 * (y * chosen.width + x);
      const r = chosen.data[i]!, g = chosen.data[i + 1]!, b = chosen.data[i + 2]!;
      if (own) {
        if (b > 170 && b > g && b - r > 42 && g - base.data[i + 1]! > 14) lighter++;
      } else {
        if (Math.abs(r - base.data[i]!) > 12) other++;
        // The head and shoulders of the 0.58-tile worker occupy the
        // upper half of its roughly 60-pixel silhouette at this zoom.
        // Exclude the orange awning under its feet.
        const up = red.y - y / scale;
        if (up > 22 && up < 59 && r > 177 && r - g > 71 && r - b > 65) scarlet++;
      }
    }
  }
  expect(lighter / (scale * scale), 'the selected blue worker brightens over the roof').toBeGreaterThan(180);
  expect(other, 'no change to the neighbouring enemy').toBe(0);
  expect(scarlet / (scale * scale), 'the red player keeps a saturated red').toBeGreaterThan(300);
});

test('an overlapping silhouette follows selection, then returns to the nearer player', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'occlusion-showcase-fixture');
  const origin = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.clearSelection();
    api.setCameraZoom(2.32);
    api.centerCameraOnWorldPosition(9, 9);
    if (!api.selectEntityAtCell(7, 7) || !api.issueMoveCommand(8, 6)) throw Error('Worker did not move');
    const { left, top, width } = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
    const red = api.worldToScreen(8.75, 7);
    return { x: red.x - left, y: red.y - top, width };
  });
  // Draw the approach so the displayed positions include their motion
  // history. The rear worker crosses the nearer red one at this point.
  for (const ticks of [12, 6, 6]) {
    await game.waitForRenderedFrames(page, 2);
    await page.evaluate(count => { window.__AOE2_TEST__!.stepTicks(count, 100); }, ticks);
  }
  const selected = await capture(page);
  const positions = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const covered = api.getOccludedUnitStates();
    api.clearSelection();
    return covered;
  });
  expect(positions).toHaveLength(2);
  const clear = await capture(page);
  expect(await page.evaluate(() => window.__AOE2_TEST__!.getOccludedUnitStates())).toEqual(positions);
  const scale = selected.width / origin.width;
  let swapped = 0, scarlet = 0;
  for (let y = Math.floor((origin.y - 100) * scale); y < origin.y * scale; y++) {
    for (let x = Math.floor((origin.x - 25) * scale); x < (origin.x + 25) * scale; x++) {
      const i = 4 * (y * selected.width + x);
      const r = clear.data[i], g = clear.data[i + 1], b = clear.data[i + 2];
      if (r > 177 && r - g > 71 && r - b > 65) {
        scarlet++;
        if (selected.data[i + 2] - selected.data[i] > 60) swapped++;
      }
    }
  }
  // At the crossing the smaller worker covers just over a quarter of
  // the red cue. Count only pixels that restore its saturated team dye.
  expect(scarlet / scale ** 2, 'the nearer worker remains readable').toBeGreaterThan(630);
  expect(swapped, 'same pose, overlapping blue pixels now belong to red').toBeGreaterThan(0.2 * scarlet);
});
