import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

function step(page: Page, ticks: number) {
  return page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), ticks);
}

test('Alt+T keeps the next Villager inside and G sends it to the new bush', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const start = await game.getEconomyState(page);
  const bush = start.resources.find(r => r.x === 5 && r.y === 10)!;
  const initial = start.units.filter(u => u.owner === 1).map(u => u.id);
  await page.keyboard.press('h');
  const label = page.locator('[data-selection-detail-value="rally"]');
  const count = page.locator('[data-selection-detail-value="inventory"]');
  const flag = page.locator('[data-command="set-gather-point"]');
  await page.keyboard.press('t');
  await page.keyboard.press('Alt+t');
  await expect(label).toHaveText('Inside');
  await expect(page.locator('[data-rally-point]')).toBeVisible();
  await expect(flag).toHaveAttribute('aria-pressed', 'false');
  await flag.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText('Alt+T');
  await page.keyboard.press('q');
  await step(page, 250);
  await expect(count).toHaveText('1 / 15 garrisoned');
  expect((await game.getSelectionState(page)).attack).toBe(5);
  expect((await game.getEconomyState(page)).units.filter(u => u.owner === 1)).toHaveLength(initial.length);
  await game.clickUnit(page, bush.id, 'right');
  await expect(label).toHaveText('Berry Bush');
  await page.keyboard.press('g');
  await step(page, 1);
  await expect(count).toHaveText('0 / 15 garrisoned');
  expect((await game.getSelectionState(page)).attack).toBeNull();
  const recruit = (await game.getEconomyState(page)).units.find(u => u.owner === 1 && !initial.includes(u.id));
  expect(recruit).toMatchObject({ unitType: 'villager', x: 7, y: 10 });
  await step(page, 100);
  const remaining = (await game.getEconomyState(page)).resources.find(r => r.id === bush.id)!;
  expect(remaining.amount).toBeLessThan(bush.amount);
});

test('using T on a Barracks holds the soldier until G', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'building-card-keys-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(3.5, 11.5));
  await game.waitForRenderedFrames(page, 2);
  await game.clickWorldPosition(page, 3.5, 11.5);
  await expect(page.locator('[data-selection-name]')).toHaveText('Barracks');
  await page.keyboard.press('t');
  await game.clickWorldPosition(page, 3.5, 11.5);
  await expect(page.locator('[data-selection-detail-value="rally"]')).toHaveText('Inside');
  await page.keyboard.press('q');
  await step(page, 210);
  await expect(page.locator('[data-selection-detail-value="inventory"]')).toHaveText('1 / 10 garrisoned');
  await expect(page.locator('[data-command="action-ungarrison"]')).toHaveAccessibleName('Ungarrison');
  await page.keyboard.press('g');
  await step(page, 2);
  const army = (await game.getEconomyState(page)).units.filter(u => u.owner === 1);
  expect(army).toMatchObject([{ unitType: 'militia', task: 'idle' }]);
});
