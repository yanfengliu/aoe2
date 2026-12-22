import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

// Two cells apart on each axis projects to the same screen column. The tip
// of a fir used to intercept a normal order at the centre of the first seam.
for (const [width, height] of [[1920, 1080], [800, 600]] as const) {
  test(`a worker can pick both the gold and the tree in front at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    await page.mouse.move(width / 2, height / 2);
    await page.keyboard.press('Period');
    await game.waitForRenderedFrames(page, 2);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    const click = async (x: number, y: number) => {
      const point = await page.evaluate(([x, y]) => window.__AOE2_TEST__!.worldToScreen(x, y), [x, y]);
      await page.mouse.click(point.x, point.y, { button: 'right' });
      await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
      return (await game.getEconomyState(page)).villagers.find(u => u.owner === 1)!.desiredResource;
    };
    expect.soft(await click(5, 12)).toBe('gold');
    expect.soft(await click(7, 14)).toBe('wood');
    expect(await click(5, 12)).toBe('gold');
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(172, 100); });
    const end = await game.getEconomyState(page);
    const ore = end.resources.find(r => r.x === 5 && r.y === 12)!;
    expect(ore.amount).toBeLessThan(ore.maxAmount);
    expect(end.resources.find(r => r.x === 6 && r.y === 12)!.amount).toBe(800);
  });
}
