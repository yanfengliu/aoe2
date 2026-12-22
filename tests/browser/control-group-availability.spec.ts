import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function advance(page: Page, ticks: number) {
  await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), ticks);
  await game.waitForRenderedFrames(page, 2);
}

async function selected(page: Page, ...ids: number[]) {
  await expect.poll(async () => (await game.getSelectionState(page)).selectedEntityIds).toEqual(ids);
}

test('1 and Shift+1 skip a sheltered Villager until G sends them out again', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const { units } = await game.getEconomyState(page);
  const [inside, outside, extra] = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  await game.clickUnit(page, inside!);
  await page.keyboard.down('Shift');
  try { await game.clickUnit(page, outside!); }
  finally { await page.keyboard.up('Shift'); }
  await selected(page, inside!, outside!);
  await page.keyboard.press('Control+Digit1');
  await game.clickUnit(page, inside!);
  await selected(page, inside!);
  await page.keyboard.press('f');
  await advance(page, 150);
  await page.keyboard.press('h');
  const occupants = page.getByRole('group', { name: 'Garrisoned units' }).getByRole('button');
  await expect(occupants).toHaveCount(1);
  await expect(occupants).toHaveAttribute('data-selection-member', String(inside));

  await page.keyboard.press('Digit1');
  await selected(page, outside!);
  await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
  await expect(page.locator('[data-command="seek-shelter"]')).toBeEnabled();
  await game.clickUnit(page, extra!);
  await page.keyboard.press('Shift+Digit1');
  await selected(page, extra!, outside!);
  await expect(page.locator('[data-selection-name]')).toHaveText('2 Villagers Selected');

  await page.keyboard.press('h');
  await page.keyboard.press('g');
  await advance(page, 2);
  await page.keyboard.press('Digit1');
  await selected(page, inside!, outside!);
});

test('a group entirely aboard leaves the ship selected and can be recalled after landing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'transport-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 10));
  await game.waitForRenderedFrames(page, 2);
  const { units } = await game.getEconomyState(page);
  const passenger = units.find(u => u.unitType === 'militia')!.id;
  const ship = units.find(u => u.unitType === 'transport-ship')!.id;
  await game.clickUnit(page, passenger);
  await page.keyboard.press('Control+Digit1');
  await game.clickUnit(page, ship, 'right');
  await advance(page, 3);
  await game.clickUnit(page, ship);
  const unload = page.locator('[data-command="unload"]');
  await expect(unload).toBeVisible();
  for (const key of ['Shift+Digit1', 'Digit1']) {
    await page.keyboard.press(key);
    await game.waitForRenderedFrames(page, 1);
    await selected(page, ship);
    await expect(unload).toBeVisible();
  }
  await page.keyboard.press('q');
  await game.clickCell(page, 18, 10);
  await advance(page, 80);
  await page.keyboard.press('Digit1');
  await selected(page, passenger);
});
