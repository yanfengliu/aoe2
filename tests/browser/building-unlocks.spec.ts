import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test('a Feudal Villager can place a tower and both stone defences before building a Barracks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'feudal-blacksmith-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(10, 10));
  await game.waitForRenderedFrames(page, 2);
  const start = await game.getEconomyState(page);
  const worker = start.units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  expect(start.buildings.some(b => b.owner === 1 && b.buildingType === 'barracks')).toBe(false);
  await game.clickUnit(page, worker.id);
  await expect(page.locator('[data-command="build-blacksmith"]')).toBeVisible();
  await expect(page.locator('[data-command="build-market"]')).toHaveCount(0);
  await page.keyboard.press('w');
  const barracks = page.locator('[data-command="build-barracks"]');
  await barracks.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText('Required for the Stable and Archery Range.');
  await expect(page.locator('[data-command="build-stable"]')).toHaveCount(0);
  for (const [type, key] of [['stone-wall', 'd'], ['stone-gate', 'z'], ['watch-tower', 'f']] as const) {
    await expect(page.locator('[data-command="build-' + type + '"]')).toBeVisible();
    await page.keyboard.press(key);
    expect((await game.getSelectionState(page)).placementMode).toBe(type);
    if (type === 'watch-tower') break;
    await page.keyboard.press('Escape');
    await page.keyboard.press('w');
  }
  await game.clickCell(page, 9, 14);
  await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(1, 100));
  expect((await game.getEconomyState(page)).buildings.find(b => b.buildingType === 'watch-tower'))
    .toMatchObject({ x: 9, y: 14, isComplete: false });
});

test('the first Mill opens the Market command and losing it does not hide the command', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'castle-town-center-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(12, 10));
  await game.waitForRenderedFrames(page, 2);
  const first = (await game.getEconomyState(page)).units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  await game.clickUnit(page, first.id);
  const market = page.locator('[data-command="build-market"]');
  const mill = page.locator('[data-command="build-mill"]');
  await expect(market).toHaveCount(0);
  await mill.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText('Required for the Market.');
  await mill.click();
  await game.clickCell(page, 14, 8);
  const advance = (t: number) => page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), t);
  await advance(1);
  await expect(market).toHaveCount(0);
  await advance(600);
  await expect(market).toBeVisible();
  await game.clickCell(page, 14, 8);
  await expect(page.locator('[data-selection-name]')).toHaveText('Mill');
  await page.keyboard.press('Delete');
  await advance(1);
  expect((await game.getEconomyState(page)).buildings.some(b => b.buildingType === 'mill')).toBe(false);
  await game.clickUnit(page, first.id);
  await market.click();
  expect((await game.getSelectionState(page)).placementMode).toBe('market');
});
