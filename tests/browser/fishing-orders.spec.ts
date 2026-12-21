import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function selectDock(page: Page) {
  await game.waitForPausedBootWithSeed(page, 'naval-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 10));
  await game.waitForRenderedFrames(page, 2);
  await game.clickWorldPosition(page, 12.5, 9.5);
  await expect(page.locator('[data-selection-name]')).toHaveText('Dock');
  const start = await game.getEconomyState(page);
  return start.resources.find(r => r.x === 17 && r.y === 10)!;
}

async function advance(page: Page, ticks: number) {
  return page.evaluate(count => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(count, 100);
    const state = api.getEconomyState();
    return {
      boat: state.units.find(u => u.unitType === 'fishing-ship')!,
      food: state.playerResources[1]!.food,
      near: state.resources.find(r => r.x === 16 && r.y === 8)!.amount,
      far: state.resources.find(r => r.x === 17 && r.y === 10)!.amount,
    };
  }, ticks);
}

test('the Dock flag assigns the farther fish and the boat returns to them after unloading', async ({ page }) => {
  const fish = await selectDock(page);
  await game.clickUnit(page, fish.id, 'right');
  await expect(page.locator('[data-selection-detail-value="rally"]')).toHaveText('Fish');
  await expect(page.locator('[data-rally-point]')).toBeVisible();
  await page.keyboard.press('q');
  const first = await advance(page, 500);
  expect(first.boat.task).toBe('gathering');
  expect(first.far).toBeLessThan(fish.amount);
  const second = await advance(page, 400);
  expect(second.food).toBe(first.food + 15);
  expect(second.near).toBe(200);
  expect(second.far).toBeLessThan(fish.amount - 15);
});

test('right-clicking fish and using A delivers just this catch and resumes the same spot', async ({ page }) => {
  const fish = await selectDock(page);
  await page.keyboard.press('q');
  const { boat } = await advance(page, 410);
  await game.waitForRenderedFrames(page, 1);
  await game.clickUnit(page, boat.id);
  await expect(page.locator('[data-selection-name]')).toHaveText('Fishing Ship');
  await game.clickUnit(page, fish.id, 'right');
  const working = await advance(page, 100);
  await expect(page.locator('[data-selection-activity]')).toHaveText('Gathering food');
  const catchSize = fish.amount - working.far;
  expect(catchSize).toBeGreaterThan(0);
  await expect(page.locator('[data-command="drop-off"]')).toBeEnabled();
  await page.keyboard.press('a');
  const next = await advance(page, 160);
  expect(next.food).toBe(working.food + catchSize);
  expect(next.far).toBeLessThan(working.far);
  expect(next.near).toBe(200);
});


test('Alt and right-click shelter a Fishing Ship, then G releases it to the active fish flag', async ({ page }) => {
  const fish = await selectDock(page);
  await game.clickUnit(page, fish.id, 'right');
  await page.keyboard.press('q');
  const first = await advance(page, 512);
  expect(first.boat.task).toBe('gathering');
  await game.waitForRenderedFrames(page, 2);
  await game.clickUnit(page, first.boat.id);
  await expect(page.locator('[data-selection-name]')).toHaveText('Fishing Ship');
  await page.keyboard.down('Alt');
  try {
    await game.clickWorldPosition(page, 12.5, 9.5, 'right');
  } finally {
    await page.keyboard.up('Alt');
  }
  const safe = await advance(page, 115);
  expect(safe.boat).toBeUndefined();
  await game.clickWorldPosition(page, 12.5, 9.5);
  const count = page.locator('[data-selection-detail-value="inventory"]');
  await expect(count).toHaveText('1 / 5 garrisoned');
  expect((await game.getSelectionState(page)).attack).toBeNull(); // Dark Age
  await page.keyboard.press('g');
  const next = await advance(page, 110);
  await expect(count).toHaveText('0 / 5 garrisoned');
  expect(next.boat.id).toBe(first.boat.id);
  expect(next.far).toBeLessThan(first.far);
  expect(next.near).toBe(200);
});
