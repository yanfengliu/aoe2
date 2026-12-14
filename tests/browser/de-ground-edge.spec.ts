import { expect, test } from '@playwright/test';

import { median } from './helpers/deGroundRim';
import * as game from './helpers/gameTestHelpers';
import { waitForLightPausedBoot } from './helpers/lightPausedBoot';

// Walk to a mixed shore. The bottom face of the map is in view here, including its two ends under fog.
for (const tier of ['single-sample', 'blend'] as const) {
  test(`Natural ground shows a bank below the turf and deeper water below the shore in ${tier}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript((value) => {
      window.localStorage.setItem('aoe2:de-ground-tier', value);
    }, tier);
    await waitForLightPausedBoot(page, 'arabia');
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      const { mapWidth, mapHeight } = api.getRenderState().frame!;
      api.selectUnitsInBox(0, 0, mapWidth, mapHeight);
      api.issueMoveCommand(12, 31);
      api.advanceTicks(260);
      api.setCameraZoom(1.8);
      api.centerCameraOnWorldPosition(11, 35);
    });
    await game.waitForRenderedFrames(page, 2);
    const samples = await page.evaluate(async () => {
      const api = window.__AOE2_TEST__!;
      const { frame, entities } = api.getRenderState();
      const { mapWidth, mapHeight, visibleCells, exploredCells } = frame!;
      const kinds = new Map(entities.filter((e) => e.layer === 'terrain').map((e) => [e.y * mapWidth + e.x, e.entityType]));
      const rect = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
      const image = new Image();
      image.src = api.captureWorldFrame().dataUrl;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      const scale = image.width / rect.width;
      // worldToScreen takes cell centres. One vertical world unit projects to sqrt(3/2) half-tile widths.
      const origin = api.worldToScreen(0, 0);
      const dx = api.worldToScreen(1, 0).x - origin.x;
      const dy = api.worldToScreen(1, 0).y - origin.y;
      const rise = dx * Math.sqrt(1.5) * scale;
      const land: number[] = [];
      const water: number[] = [];
      const bankFall: number[] = [];
      const grain: number[] = [];
      const waterFall: number[] = [];
      const unknown: number[] = [];
      for (let x = 0; x < mapWidth; x += 1) {
        const cell = (mapHeight - 1) * mapWidth + x;
        for (const offset of [-0.12, 0, 0.12]) {
          const px = Math.round((origin.x - rect.left + dx * (x + offset - (mapHeight - 0.5))) * scale);
          const py = (origin.y - rect.top + dy * (x + offset + (mapHeight - 0.5))) * scale;
          if (px < 1 || px >= image.width - 1 || py < 0 || py + rise >= image.height) continue;
          const at = (depth: number) => {
            const i = 4 * (px + image.width * Math.round(py + depth * rise));
            return { r: pixels[i]!, g: pixels[i + 1]!, b: pixels[i + 2]! };
          };
          const { r, g, b } = at(0.42);
          if (!exploredCells.includes(cell)) unknown.push(Math.max(r, g, b));
          if (!visibleCells.includes(cell)) continue;
          const sea = kinds.get(cell) === 'water';
          if (sea) water.push(b - r);
          else {
            land.push(r - g);
            // Sample inside the earth, away from the turf and the bottom fade.
            // Look for small local changes that survive mip filtering.
            let texture = 0;
            for (let j = 0; j < 18; j++) {
              const depth = 0.22 + j * 0.025;
              const a = at(depth), b = at(depth + 0.03);
              texture += Math.abs(a.r + a.g + a.b - b.r - b.g - b.b);
            }
            grain.push(texture / (3 * 18));
          }
          (sea ? waterFall : bankFall).push(at(0.12).g - at(0.86).g);
        }
      }
      return { tier: api.getWorldRendererState().groundTier, land, water, bankFall, waterFall, grain, unknown };
    });
    expect(samples.tier).toBe(tier);
    expect(samples.unknown.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...samples.unknown)).toBeLessThanOrEqual(1);
    expect(samples.land.length).toBeGreaterThanOrEqual(9);
    expect(samples.water.length).toBeGreaterThanOrEqual(3);
    expect(median(samples.water)).toBeGreaterThan(8);
    expect(median(samples.land)).toBeGreaterThan(8);
    expect(median(samples.bankFall)).toBeGreaterThan(10);
    expect(median(samples.grain)).toBeGreaterThan(3.25);
    expect(median(samples.waterFall)).toBeGreaterThan(10);
  });
}
