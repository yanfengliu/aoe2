import { test, expect } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

for (const width of [800, 1120, 1121, 1440]) {
  test('names a repair without moving the command deck at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 800 ? 600 : 800 });
    await game.waitForPausedBootWithSeed(page, 'repair-fixture');
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      api.setCameraZoom(1.42);
      api.centerCameraOnWorldPosition(15, 17);
    });
    await game.waitForRenderedFrames(page, 2);
    const [worker] = await game.getRenderedOwnedUnits(page, 1, 'villager');
    await game.clickUnit(page, worker!.id);
    const line = page.locator('[data-selection-activity]');
    await expect(line).toHaveText('Idle');
    const button = page.locator('[data-command="build-house"]');
    const start = await button.boundingBox();
    expect(start).not.toBeNull();
    await game.clickWorldPosition(page, 15, 15, 'right');
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(65, 100); });
    await expect(line).toHaveText('Repairing House');
    await expect(line).toHaveAttribute('data-tooltip', 'Repairing House');
    expect(await button.boundingBox()).toEqual(start);
    // A line clamp can hide text without a horizontal scrollbar. Measure
    // the complete label in the same font as the line the player sees.
    const bounds = await line.evaluate(el => {
      const style = getComputedStyle(el);
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      return { needed: ctx.measureText(el.textContent!).width, available: el.clientWidth };
    });
    expect(bounds.needed, 'full order is visible').toBeLessThanOrEqual(bounds.available + 1);
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(230, 100); });
    await expect(line).toHaveText('Idle');
    expect(await button.boundingBox()).toEqual(start);
  });
}
