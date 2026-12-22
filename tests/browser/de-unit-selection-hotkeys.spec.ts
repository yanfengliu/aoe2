import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

const selected = async (page: Page) => (await game.getSelectionState(page)).selectedEntityIds;

async function nextTick(page: Page) {
  await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(1, 100));
  await game.waitForRenderedFrames(page, 2);
}

test('Shift+Period selects idle Villagers, leaving a working group member at the tree', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'queued-orders-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(13, 13));
  await game.waitForRenderedFrames(page, 2);
  const { units } = await game.getEconomyState(page);
  const workers = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  expect(workers).toHaveLength(2);
  await game.clickUnit(page, workers[0]!);
  await page.keyboard.press('Control+Digit1');
  await page.keyboard.press('Shift+Period');
  await expect.poll(() => selected(page)).toEqual(workers);
  await expect(page.locator('[data-selection-name]')).toHaveText('2 Villagers Selected');
  await page.keyboard.press('Digit1');
  await expect.poll(() => selected(page)).toEqual([workers[0]]);
  const bell = page.locator('[data-hud="idle-villager-bell"]');
  await bell.hover();
  const tip = page.locator('[data-hud-tooltip-active="true"]');
  await expect(tip).toContainText('2 idle villagers');
  await expect(tip).toContainText('Shift-click');
  await expect(tip).toContainText('Shift+Period');
  await expect(tip.locator('kbd')).toHaveAttribute('data-key', '.');
  await bell.click({ modifiers: ['Shift'] });
  await expect.poll(() => selected(page)).toEqual(workers);
  await page.mouse.move(300, 220);
  await expect(tip).toBeHidden();

  await page.keyboard.press('Digit1');
  await expect.poll(() => selected(page)).toEqual([workers[0]]);
  await game.clickCell(page, 12, 14, 'right');
  await expect(bell.locator('[data-idle-count]')).toHaveText('1');
  await page.keyboard.press('Shift+Period');
  await expect.poll(() => selected(page)).toEqual([workers[1]]);
  await page.keyboard.press('Digit1');
  await expect.poll(() => selected(page)).toEqual([workers[0]]);
  await nextTick(page);
  await page.keyboard.press('Shift+Period');
  await expect.poll(() => selected(page)).toEqual([workers[1]]);
  await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
});

test('Shift+Comma skips the attacking Archer while Ctrl+Comma selects it without moving the camera', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'queued-orders-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(13, 19));
  await game.waitForRenderedFrames(page, 2);
  const { units, buildings } = await game.getEconomyState(page);
  const archer = units.find(u => u.owner === 1 && u.unitType === 'archer')!.id;
  const enemy = units.find(u => u.owner === 2 && u.unitType === 'militia' && u.x === 14)!.id;
  const home = buildings.find(s => s.owner === 1 && s.buildingType === 'town-center')!.id;
  await page.keyboard.press('Shift+Comma');
  await expect.poll(() => selected(page)).toEqual([archer]);
  await game.clickUnit(page, enemy, 'right');
  await page.keyboard.press('h');
  await expect.poll(() => selected(page)).toEqual([home]);
  await page.keyboard.press('Shift+Comma');
  await game.waitForRenderedFrames(page, 1);
  expect(await selected(page)).toEqual([home]);
  await nextTick(page);

  await page.keyboard.press('h');
  await expect.poll(() => selected(page)).toEqual([home]);
  await page.keyboard.press('Shift+Comma');
  await game.waitForRenderedFrames(page, 1);
  expect(await selected(page)).toEqual([home]);
  const camera = await game.getCameraState(page);
  await page.keyboard.press('Control+Comma');
  await expect.poll(() => selected(page)).toEqual([archer]);
  await expect(page.locator('[data-selection-name]')).toHaveText('Archer');
  expect(await game.getCameraState(page)).toEqual(camera);
});

test('Alt+Comma filters the drawn soldiers before the 60 cap and the menu blocks selection keys', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
  const { units, buildings } = await game.getEconomyState(page);
  const soldiers = units.filter(u => u.owner === 1).map(u => u.id).sort((a, b) => a - b);
  expect(soldiers).toHaveLength(64);
  const home = buildings.find(s => s.owner === 1 && s.buildingType === 'town-center')!.id;
  await page.keyboard.press('h');
  await page.locator('[data-hud="menu-button"]').click();
  await expect(page.locator('[data-hud="game-menu"]')).toBeVisible();
  await page.keyboard.press('Control+Comma');
  await game.waitForRenderedFrames(page, 1);
  expect(await selected(page)).toEqual([home]);
  await page.locator('[data-hud="menu-resume"]').click();
  await page.mouse.move(400, 300);
  await page.keyboard.press('Alt+Comma');
  await game.waitForRenderedFrames(page, 1);
  expect(await selected(page)).toEqual([home]);
  await page.keyboard.press('Control+Comma');
  await expect.poll(() => selected(page)).toEqual(soldiers.slice(0, 60));
  await expect(page.locator('[data-selection-member]')).toHaveCount(60);

  // The rear rank is outside the view and the last four by id are now central.
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.setCameraZoom(2.4);
    api.centerCameraOnWorldPosition(27.5, 27.5);
  });
  await game.waitForRenderedFrames(page, 2);
  const camera = await game.getCameraState(page);
  await page.keyboard.press('Alt+Comma');
  await expect.poll(() => selected(page)).toContain(soldiers.at(-1));
  const inView = await selected(page);
  expect(inView).not.toContain(soldiers[0]);
  expect(inView.length).toBeLessThan(60);
  expect(inView).toEqual(soldiers.filter(id => inView.includes(id)));
  expect(await game.getCameraState(page)).toEqual(camera);
});

test('Alt+Comma sees the new view even before the frame after a tick', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
  await page.keyboard.press('h');
  // Deliver the key in the same task as the camera jump and the new
  // snapshot, before the next animation frame can publish the outlines.
  const immediate = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.centerCameraOnWorldPosition(27, 27);
    api.setCameraZoom(2.4);
    api.advanceTicks(1);
    document.dispatchEvent(new KeyboardEvent('keydown', {
      code: 'Comma', key: ',', altKey: true, bubbles: true, cancelable: true,
    }));
    return api.getSelectionState().selectedEntityIds;
  });
  expect(immediate.length).toBeGreaterThan(1);
  expect(immediate.length).toBeLessThan(60);
  await game.waitForRenderedFrames(page, 2);
  await page.keyboard.press('Alt+Comma');
  expect(await selected(page)).toEqual(immediate);
});

test('Shift+Delete never goes through a menu to the selected army', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
  await page.keyboard.press('Control+Comma');
  const before = await selected(page);
  expect(before).toHaveLength(60);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-hud="game-menu"]')).toBeVisible();
  await page.keyboard.press('Shift+Delete');
  await page.keyboard.press('h');
  await page.keyboard.press('Escape');
  await nextTick(page);
  expect(await selected(page)).toEqual(before);
  expect((await game.getEconomyState(page)).units.filter(u => u.owner === 1)).toHaveLength(64);
});
