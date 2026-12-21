import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function step(page: Page, count: number) {
  await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), count);
  await game.waitForRenderedFrames(page, 2);
}

async function strait(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForPausedBootWithSeed(page, 'transport-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 10));
  await game.waitForRenderedFrames(page, 2);
  const { units } = await game.getEconomyState(page);
  const person = units.find(u => u.unitType === 'militia')!.id;
  const ship = units.find(u => u.unitType === 'transport-ship')!.id;
  const find = async (id: number) => (await game.getEconomyState(page)).units.find(u => u.id === id);
  return { person, ship, find };
}

for (const queue of [false, true]) {
  test((queue ? 'Shift' : 'plain') + ' right-click boards the hull and one beach order lands the passenger', async ({ page }) => {
    const { person, ship, find } = await strait(page);
    await game.clickUnit(page, person);
    await game.clickCell(page, 9, 14, 'right');
    await step(page, 140);
    expect(await find(person)).toMatchObject({ x: 9, y: 14 });
    if (queue) {
      await game.clickCell(page, 9, 8, 'right');
      await page.keyboard.down('Shift');
    }
    try { await game.clickUnit(page, ship, 'right'); }
    finally { if (queue) await page.keyboard.up('Shift'); }
    await step(page, 2);
    expect(await find(person)).toBeDefined();
    const visited = await page.evaluate(id => {
      const cells = [];
      const api = window.__AOE2_TEST__!;
      for (let tick = 0; tick < 300; tick++) {
        const walker = api.getEconomyState().units.find(u => u.id === id);
        if (!walker) break;
        cells.push([walker.x, walker.y]);
        api.stepTicks(1, 100);
      }
      return cells;
    }, person);
    expect(await find(person)).toBeUndefined();
    expect(visited.at(-1)).toEqual([13, 10]);
    if (queue) expect(visited).toContainEqual([9, 8]);
    await game.waitForRenderedFrames(page, 2);
    await game.clickUnit(page, ship);
    if (queue) {
      await game.clickCell(page, 15, 14, 'right');
      await page.keyboard.down('Shift');
    }
    try { await game.clickCell(page, 18, 10, 'right'); }
    finally { if (queue) await page.keyboard.up('Shift'); }
    await step(page, 2);
    expect(await find(person)).toBeUndefined();
    await step(page, 270);
    expect(await find(ship)).toMatchObject({ x: 17, y: 10 });
    expect(await find(person)).toMatchObject({ x: 18, y: 10 });
  });
}

for (const input of ['key', 'picture']) {
  test('a loaded ship offers Unload by ' + input + ' and lets the player cancel, then choose a shore', async ({ page }) => {
    const { person, ship, find } = await strait(page);
    await game.clickUnit(page, ship);
    const unload = page.locator('[data-command="unload"]');
    const patrol = page.locator('[data-command="patrol"]');
    await expect(patrol).toBeVisible();
    await game.clickUnit(page, person);
    await game.clickUnit(page, ship, 'right');
    await step(page, 3);
    expect(await find(person)).toBeUndefined();
    await game.clickUnit(page, ship);
    await expect(unload).toBeVisible();
    await expect(unload).toHaveText('');
    await expect(unload.locator('svg')).toHaveCount(1);
    await expect(unload).toHaveAccessibleName('Unload');
    await expect(unload).toHaveAttribute('aria-keyshortcuts', 'Q');
    await expect(patrol).toHaveCount(0);
    await unload.hover();
    await expect(page.locator('[data-hud="tooltip"]')).toContainText('shore');
    const arm = async () => {
      if (input === 'key') await page.keyboard.press('q');
      else await unload.click();
      await expect(unload).toHaveAttribute('aria-pressed', 'true');
    };
    await arm();
    await page.keyboard.press('Escape');
    await expect(unload).toHaveAttribute('aria-pressed', 'false');
    await arm();
    await game.clickCell(page, 18, 10, 'right');
    await step(page, 100);
    expect(await find(ship)).toMatchObject({ x: 14, y: 10 });
    expect(await find(person)).toBeUndefined();
    await arm();
    await game.clickCell(page, 18, 10);
    await step(page, 80);
    expect(await find(person)).toMatchObject({ x: 18, y: 10 });
    await expect(patrol).toBeVisible();
    await expect(unload).toHaveCount(0);
  });
}
