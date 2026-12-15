import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

test.describe('voxel terrain and water presentation', () => {

  for (const tier of ['single-sample', 'blend'] as const) {
    test(`keeps a dark blue-green pool without a continuous white rim on ${tier}`, async ({ page }) => {
      await page.addInitScript(value => localStorage.setItem('aoe2:de-ground-tier', value), tier);
      await game.waitForPausedBootWithSeed(page, 'terrain-water-motion-fixture');
      await page.evaluate(() => {
        const api = window.__AOE2_TEST__!;
        api.setCameraZoom(1.9);
        api.centerCameraOnWorldPosition(15, 6);
      });
      await game.waitForRenderedFrames(page, 2);
      const sample = await page.evaluate(async () => {
        const api = window.__AOE2_TEST__!;
        const rect = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
        const image = new Image();
        image.src = api.captureWorldFrame().dataUrl;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0,0,image.width,image.height).data;
        // The lake covers cells (15,2) through (22,9). Sample across
        // its clear west bank, avoiding the corners and any actors.
        function offset(x: number, y: number) {
          const point = api.worldToScreen(x,y);
          const u = Math.floor((point.x - rect.left) * image.width / rect.width);
          const v = Math.floor((point.y - rect.top) * image.height / rect.height);
          if (u < 0 || u >= image.width || v < 0 || v >= image.height) throw Error('Bank outside frame');
          return 4 * (u + image.width * v);
        }
        let white = 0, blue = 0, grass = 0;
        for (let t = 0; t < 160; t++) {
          const y = 3 + t / 32;
          const lake = offset(16,y), meadow = offset(13,y);
          if (pixels[lake+2]! > pixels[lake]! + 35) blue++;
          if (pixels[meadow+1]! > pixels[meadow+2]! + 20) grass++;
          for (let i = -15; i <= 15; i++) {
            const p = offset(14.5 + i / 50,y);
            if (Math.min(pixels[p]!,pixels[p+1]!,pixels[p+2]!) > 183) {
              white++;
              break;
            }
          }
        }
        return { white,blue,grass };
      });
      expect(sample.grass).toBeGreaterThan(140);
      expect(sample.blue).toBeGreaterThan(140);
      expect(sample.white).toBeLessThan(40);
    });
  }

  test('seeking home after playback returns to the opening water and unit poses', async ({ page }) => {
    // 86-tick setup, replay open, live playback to tick >= 5 and two full canvas PNG captures measured 18.6s on Azure westcentralus (CI run 49420046629) and 25.7s on westus2 (49399211563).
    test.setTimeout(60_000);
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    await page.evaluate(async () => {
      const api = window.__AOE2_TEST__!;
      api.stepTicks(86, 100);
      await api.replay.seedPriorSession();
      api.replay.openReplayLoadDialog();
    });
    await page.getByTestId('replay-load-tab-prior').click();
    await page.getByTestId('replay-load-prior-row').first().click();
    const slider = page.getByTestId('timeline-range');
    const capture = async (tick: number) => {
      await page.waitForFunction(t => {
        const api = window.__AOE2_TEST__!;
        const metrics = api.getWorldRendererState().metrics;
        return api.getRenderState().tick === t && metrics.presentedRevision !== null
          && metrics.presentedEpoch === metrics.acceptedEpoch && metrics.presentedRevision === metrics.acceptedRevision;
      }, tick);
      return sha256(await page.evaluate(() => window.__AOE2_TEST__!.captureWorldFrame().dataUrl));
    };
    await slider.press('Home');
    const first = await capture(0);
    await page.getByTestId('timeline-play-toggle').click();
    await page.waitForFunction(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick() >= 5);
    await slider.press('Home');
    expect(await capture(0)).toBe(first);
  });

  test('animates reflective wave cues only with displayed simulation time', async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'terrain-water-motion-fixture');
    const snapshot = await game.getSnapshot(page);
    const frame = snapshot.renderState.frame!;
    const terrainCenter = await game.getMinimapPoint(
      page,
      12 / frame.mapWidth,
      12 / frame.mapHeight,
    );
    await page.mouse.click(terrainCenter.x, terrainCenter.y);
    await expect.poll(() => page.evaluate(() => {
      const metrics = window.__AOE2_TEST__!.getWorldRendererState().metrics;
      return metrics.presentedRevision === metrics.acceptedRevision;
    })).toBe(true);

    const before = await page.evaluate(() => ({
      projected: window.__AOE2_TEST__!.getWorldRendererState().projectedShadowTriangles,
      tick: window.__AOE2_TEST__!.getRenderState().tick,
      capture: window.__AOE2_TEST__!.captureWorldFrame().dataUrl,
      metrics: window.__AOE2_TEST__!.getWorldRendererState().metrics,
    }));
    await page.waitForTimeout(150);
    const sameTime = await page.evaluate(() => ({
      tick: window.__AOE2_TEST__!.getRenderState().tick,
      capture: window.__AOE2_TEST__!.captureWorldFrame().dataUrl,
      metrics: window.__AOE2_TEST__!.getWorldRendererState().metrics,
    }));

    expect(sameTime.tick).toBe(before.tick);
    expect(sha256(sameTime.capture)).toBe(sha256(before.capture));
    expect(before.metrics).toMatchObject({
      // The continuous wave field occupies no instance lanes.
      materialResources: 5,
      instanceBatches: 9,
      animatedBatches: 0,
      animatedInstances: 0,
      animationMatrixUpdates: 0,
    });
    // Static flecks, grass and pebbles count toward this limit.
    expect(before.metrics.instances + before.projected).toBeLessThan(6_000);
    expect(before.metrics.drawCalls).toBeLessThanOrEqual(20);
    expect(before.metrics.triangles).toBeLessThan(100_000);

    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(1, 250); });
    await expect.poll(() => page.evaluate(() => {
      const metrics = window.__AOE2_TEST__!.getWorldRendererState().metrics;
      return metrics.presentedRevision === metrics.acceptedRevision;
    })).toBe(true);
    const advanced = await page.evaluate(() => ({
      tick: window.__AOE2_TEST__!.getRenderState().tick,
      capture: window.__AOE2_TEST__!.captureWorldFrame().dataUrl,
    }));
    // The browser host may consume one already-scheduled frame while the
    // atomic unpause/step/repause helper runs; the contract is forward display
    // progress, not a renderer-owned exact tick count.
    expect(advanced.tick).toBeGreaterThan(before.tick);
    expect(sha256(advanced.capture)).not.toBe(sha256(before.capture));

    await page.waitForTimeout(150);
    const refrozen = await page.evaluate(() => ({
      tick: window.__AOE2_TEST__!.getRenderState().tick,
      capture: window.__AOE2_TEST__!.captureWorldFrame().dataUrl,
    }));
    expect(refrozen.tick).toBe(advanced.tick);
    expect(sha256(refrozen.capture)).toBe(sha256(advanced.capture));
  });
});
