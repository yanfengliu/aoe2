import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

async function advance(page: Page, ticks: number) {
  return page.evaluate(count => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(count, 100);
    const state = api.getEconomyState();
    const bush = (y: number) => state.resources.find(r => r.x === 14 && r.y === y)!.amount;
    return {
      original: bush(16),
      flagged: bush(19),
      food: state.playerResources[1]!.food,
      carried: state.villagers.filter(v => v.owner === 1).reduce((sum, v) => sum + v.carriedAmount, 0),
      outside: state.units.filter(u => u.owner === 1 && u.unitType === 'villager').length,
    };
  }, ticks);
}

async function centerOnBushes(page: Page, x = 13, y = 14) {
  const { mapWidth, mapHeight } = await page.evaluate(() => {
    const { mapWidth, mapHeight } = window.__AOE2_TEST__!.getRenderState().frame!;
    return { mapWidth, mapHeight };
  });
  await game.clickMinimapAt(page, x / mapWidth, y / mapHeight);
  await game.waitForRenderedFrames(page, 2);
}

async function startForaging(page: Page) {
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-berry-bush-fixture');
  await centerOnBushes(page);
  const id = await page.evaluate(() => window.__AOE2_TEST__!.getEconomyState().units
    .find(u => u.owner === 1 && u.unitType === 'villager')!.id);
  await game.clickUnit(page, id);
  await game.clickCell(page, 14, 16, 'right');
  const working = await advance(page, 132);
  expect(working.original).toBeLessThan(125);
  expect(working.carried).toBe(125 - working.original);
  expect(working.carried).toBeLessThan(10);
  return working;
}

for (const key of ['f', 'b', 'g']) {
  test(`a forager answers the bell and leaves on ${key.toUpperCase()} for the right bush`, async ({ page }) => {
    const working = await startForaging(page);
    await page.keyboard.press('h');
    await page.keyboard.press('b');
    const early = await advance(page, 1);
    expect(early.outside).toBeGreaterThan(0);
    const resume = page.locator('[data-command="action-back-to-work"]');
    await expect(resume).toBeVisible();
    if (key !== 'b') {
      const inside = await advance(page, 160);
      expect(inside.outside).toBe(0);
      expect(inside.carried).toBe(working.carried);
      // Keep the second bush above the command card at 800 × 600.
      await centerOnBushes(page, 15, 18);
      await game.clickCell(page, 14, 19, 'right');
      await advance(page, 1);
      await expect(page.locator('[data-selection-detail-value="rally"]')).not.toHaveText('Right-click');
    }
    await page.keyboard.press(key);
    const after = await advance(page, 180);
    await expect(resume).toHaveCount(0);
    expect(after.outside).toBe(8);
    if (key === 'g') {
      expect(after.original).toBe(working.original);
      expect(after.flagged).toBeLessThan(working.flagged);
    } else {
      expect(after.original).toBeLessThan(working.original);
      expect(after.flagged).toBe(working.flagged);
    }
  });
}

test('right-clicking the Town Center banks a partial load exactly once', async ({ page }) => {
  const working = await startForaging(page);
  await game.clickCell(page, 9, 9, 'right');
  expect((await advance(page, 1)).food).toBe(working.food);
  const after = await advance(page, 160);
  expect(after.food).toBe(working.food + working.carried);
  expect(after.carried).toBe(0);
  expect(after.original).toBe(working.original);
  expect((await advance(page, 40)).food).toBe(after.food);
});
