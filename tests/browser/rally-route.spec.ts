import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

const seed = 'rally-gather-eligibility-fixture';

test('Shift adds ground stops and a tree to the Town Center flag', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await game.waitForPausedBootWithSeed(page, seed);
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(7, 10));
  await game.waitForRenderedFrames(page, 2);
  const tree = (await game.getEconomyState(page)).resources.find(r => r.resourceType === 'tree')!;
  await game.clickCell(page, 5, 5);
  const flag = page.locator('[data-command="set-gather-point"]');
  await flag.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText('Shift+right-click');
  await game.clickCell(page, 2, 8, 'right');
  await page.keyboard.down('Shift');
  try {
    await game.clickCell(page, 3, 15, 'right');
    await game.clickUnit(page, tree.id, 'right');
  } finally {
    await page.keyboard.up('Shift');
  }
  const stops = page.locator('[data-rally-route] text');
  await expect(stops).toHaveText(['1', '2']);
  const detail = page.locator('[data-selection-detail-value="rally"]');
  await expect(detail).toHaveText('Tree');
  expect((await game.getSelectionState(page)).rallyPoint?.via).toEqual([{ x: 2, y: 8 }, { x: 3, y: 15 }]);
  await page.keyboard.press('q');
  const step = (n: number) => page.evaluate(t => window.__AOE2_TEST__!.stepTicks(t, 100), n);
  await step(250);
  const villager = (await game.getEconomyState(page)).units.find(u => u.owner === 1)!;
  expect(villager.x).toBeLessThan(4);
  await game.clickCell(page, 11, 3, 'right');
  await expect(page.locator('[data-rally-route]')).toBeHidden();
  await step(650);
  const worked = (await game.getEconomyState(page)).resources.find(r => r.id === tree.id)!;
  expect(worked.amount).toBeLessThan(tree.amount);
});

test('the minimap and the flag tool add to the same route while paused', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, seed);
  await page.keyboard.press('h');
  await game.clickCell(page, 3, 9, 'right');
  const point = await game.getMinimapPoint(page, .60, .40);
  await page.keyboard.down('Shift');
  try {
    await page.mouse.click(point.x, point.y, { button: 'right' });
  } finally {
    await page.keyboard.up('Shift');
  }
  const second = (await game.getSelectionState(page)).rallyPoint!;
  expect(second.via).toEqual([{ x: 3, y: 9 }]);
  expect(second.x).toBeGreaterThan(30);
  await page.keyboard.press('t');
  await page.keyboard.down('Shift');
  try {
    await game.clickCell(page, 11, 3);
  } finally {
    await page.keyboard.up('Shift');
  }
  expect((await game.getSelectionState(page)).rallyPoint?.via).toEqual([
    { x: 3, y: 9 }, { x: second.x, y: second.y },
  ]);
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await expect(page.locator('[data-rally-point]')).toBeHidden();
  await expect(page.locator('[data-rally-route]')).toBeHidden();
  expect((await game.getSelectionState(page)).rallyPoint).toBeNull();
});

test('a queued walk waits until the builder finishes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'auto-mine-camp-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(11, 14));
  await game.waitForRenderedFrames(page, 2);
  const worker = (await game.getEconomyState(page)).units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  await game.clickUnit(page, worker.id);
  await game.clickBuildCommand(page, 'house');
  await game.clickCell(page, 10, 14);
  await page.keyboard.down('Shift');
  try {
    await game.clickCell(page, 7, 16, 'right');
  } finally {
    await page.keyboard.up('Shift');
  }
  await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(550, 100));
  const state = await game.getEconomyState(page);
  expect(state.buildings.find(b => b.buildingType === 'house')).toMatchObject({ isComplete: true });
  expect(state.units.find(u => u.id === worker.id)).toMatchObject({ x: 7, y: 16 });
});
