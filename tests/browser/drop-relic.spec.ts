import { test, expect } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

for (const kind of ['monk', 'missionary']) for (const input of ['picture', 'keyboard']) {
  test('a ' + kind + ' can put a relic down and pick it back up by ' + input, async ({ page }) => {
    await page.setViewportSize(input === 'picture' ? { width: 1920, height: 1080 } : { width: 800, height: 600 });
    await game.waitForPausedBootWithSeed(page, kind + '-carried-relic-fixture');
    const state = await game.getEconomyState(page);
    const worker = state.units.find(u => u.unitType === kind && u.x === 32)!;
    const relic = state.resources.find(r => r.resourceType === 'relic')!;
    const { mapWidth, mapHeight } = await page.evaluate(() => {
      const { mapWidth, mapHeight } = window.__AOE2_TEST__!.getRenderState().frame!;
      return { mapWidth, mapHeight };
    });
    await game.clickMinimapAt(page, 32 / mapWidth, 10 / mapHeight);
    await game.waitForRenderedFrames(page, 2);
    await game.clickUnit(page, worker.id);
    const button = page.locator('[data-command="drop-relic"]');
    await expect(button).toHaveCount(0);
    const step = () => page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
    await game.clickCell(page, relic.x, relic.y, 'right');
    const aim = () => page.evaluate(() => window.__AOE2_TEST__!.getArmedGroundOrder());
    await page.keyboard.press('q');
    expect(await aim()).toBe('patrol');
    await step();
    expect(await aim()).toBeNull();
    await expect(page.locator('[data-command="patrol"]')).toHaveCount(0);
    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName('Drop Relic');
    await expect(button.locator('svg')).toBeVisible();
    await expect(button).toHaveAttribute('aria-keyshortcuts', 'Q');
    await button.hover();
    const tip = page.locator('[data-hud="tooltip"]');
    await expect(tip).toContainText('Drop Relic');
    await expect(tip).toContainText('convert');
    if (input === 'picture') await button.click();
    else await page.keyboard.press('q');
    await step();
    await expect(button).toHaveCount(0);
    const ground = (await game.getEconomyState(page)).resources.find(r => r.id === relic.id)!;
    expect(ground).toMatchObject({ x: 32, y: 9 });
    await game.clickCell(page, ground.x, ground.y, 'right');
    await step();
    await expect(button).toBeVisible();
  });
}

for (const width of [640, 695, 731, 740, 741, 800, 1120, 1121, 1920]) {
  test('a relic does not move stance and formation controls at ' + width, async ({ page }) => {
    const height = width === 640 ? 560 : width <= 800 ? 600 : width <= 1280 ? 720 : 1080;
    await page.setViewportSize({ width, height });
    await game.waitForPausedBootWithSeed(page, 'missionary-carried-relic-fixture');
    await game.clickMinimapAt(page, 0.5, 0.25);
    await game.waitForRenderedFrames(page, 2);
    const rider = (await game.getEconomyState(page)).units.find(u => u.unitType === 'missionary')!;
    await game.clickUnit(page, rider.id);
    const controls = page.locator('[data-command^="stance-"], [data-command^="formation-"]');
    await expect(controls).toHaveCount(8);
    function read() {
      return controls.evaluateAll(nodes => nodes.map(button => {
        const box = button.getBoundingClientRect();
        const centre = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return [box.x, box.y, box.width, box.height, centre?.closest('button') === button];
      }));
    }
    const step = () => page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
    const before = await read();
    expect(before.every(box => box.at(-1))).toBe(true);
    await game.clickCell(page, 33, 10, 'right');
    await step();
    const drop = page.locator('[data-command="drop-relic"]');
    await expect(drop).toBeVisible();
    expect(await read()).toEqual(before);
    await expect(drop).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('q');
    await step();
    await expect(drop).toHaveCount(0);
    expect(await read()).toEqual(before);
  });
}
