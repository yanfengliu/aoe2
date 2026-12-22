import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test('a single portrait and its group agree on the hit points left', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
  const health = page.getByRole('meter', { name: 'Health', exact: true });
  for (const width of [640, 800, 1120, 1121, 1920]) {
    await page.setViewportSize({ width, height: width < 961 ? 600 : 1080 });
    await page.evaluate(() => window.__AOE2_TEST__!.selectUnitsInBox(20, 20, 23, 20));
    await expect(page.locator('[data-selection-member]')).toHaveCount(4);
    await expect(health).toHaveCount(0);
    for (const [offset, tone] of ['low', 'mid', 'high', 'high'].entries()) {
      await page.evaluate(x => window.__AOE2_TEST__!.selectEntityAtCell(x, 20), 20 + offset);
      await expect(health).toHaveAttribute('aria-valuenow', String((offset + 1) * 10));
      await expect(health).toHaveAttribute('aria-valuemax', '40');
      await expect(health).toHaveAttribute('data-selection-health', tone);
      const measure = await health.evaluate(node => {
        const bar = node.getBoundingClientRect();
        const heading = node.closest('.hud-selection-heading')!.getBoundingClientRect();
        const panel = node.closest('.hud-selection-summary')!.getBoundingClientRect();
        return {
          portion: node.firstElementChild!.getBoundingClientRect().width / node.clientWidth,
          fits: bar.top >= heading.top && bar.left >= heading.left && bar.right <= panel.right && bar.bottom <= panel.bottom,
          width: bar.width,
        };
      });
      expect(measure.portion).toBeCloseTo((offset + 1) / 4, 2);
      expect(measure.fits).toBe(true);
      expect(measure.width).toBeGreaterThan(48);
    }
  }
});

test('the default Town Center instruction fits in one line next to each label', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-detail-value="rally"]')).toHaveText('Right-click');
  await page.evaluate(async () => { await document.fonts.ready; });
  for (const width of [1121, 1280, 1920]) {
    await page.setViewportSize({ width, height: 720 });
    const wrapping = await page.locator('[data-selection-detail]').evaluateAll(rows =>
      rows.filter(row => row.getBoundingClientRect().height > 17 || row.scrollWidth > row.clientWidth + 1)
        .map(row => row.getAttribute('data-selection-detail')));
    expect(wrapping, `no second lines at ${width}px`).toEqual([]);
  }
});
