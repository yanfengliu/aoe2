import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

for (const [width, height] of [[800, 600], [1280, 720], [1920, 1080]] as const) {
  test('build icons follow their keys as buildings unlock at ' + width, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    let firstGate: { x: number; y: number } | undefined;
    for (const seed of ['feudal-missing-prereq-fixture', 'builder-cap-fixture']) {
      await game.waitForPausedBootWithSeed(page, seed);
      await page.keyboard.press('.');
      const menu = page.locator('.hud-build-menu');
      await expect(menu).toBeVisible();
      const tab = page.locator('button[data-build-page="military"]');
      const origin = await tab.boundingBox();
      await page.keyboard.press('w');
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      expect(await tab.boundingBox()).toEqual(origin);
      const centre = (slot: number) => menu.evaluate((root, i) => {
        const start = root.querySelector('[data-command="build-barracks"]')!.getBoundingClientRect();
        const style = getComputedStyle(root);
        return {
          x: start.x + start.width / 2 + i % 5 * (start.width + parseFloat(style.columnGap)),
          y: start.y + start.height / 2 + Math.floor(i / 5) * (start.height + parseFloat(style.rowGap)),
        };
      }, slot);
      const tooEarly = seed === 'feudal-missing-prereq-fixture';
      const range = await centre(1); // W
      if (tooEarly) {
        await page.mouse.click(range.x, range.y);
        await page.keyboard.press('w');
        await expect(page.locator('[data-placement-mode]')).toHaveCount(0);
      } else {
        await page.mouse.move(range.x, range.y);
        await expect(page.locator('[data-hud="tooltip"]')).toContainText('Build Archery Range');
      }
      const gate = await centre(11); // X
      firstGate ??= gate;
      expect(gate).toEqual(firstGate);
      await page.mouse.move(gate.x, gate.y);
      await expect(page.locator('[data-hud="tooltip"]')).toContainText('Build Palisade Gate');
      await page.mouse.click(gate.x, gate.y);
      await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Palisade Gate');
      await page.keyboard.press('Escape');
      await page.keyboard.press('w');
      await page.keyboard.press('x');
      await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Palisade Gate');
    }
  });
}
