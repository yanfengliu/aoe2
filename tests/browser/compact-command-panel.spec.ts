import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function compactBar(page: Page) {
  const panel = page.locator('[data-hud="selection-panel"]');
  await expect(panel.locator('[data-command-deck]')).toBeVisible();
  return panel.evaluate(root => {
    const bar = root.getBoundingClientRect();
    const deck = root.querySelector('[data-command-deck]')!.getBoundingClientRect();
    const summary = root.querySelector('.hud-selection-summary')!.getBoundingClientRect();
    const open = Math.min(summary.top, deck.top) - bar.top;
    const above = [summary, deck].every(box =>
      document.elementFromPoint(box.x + box.width / 2, bar.top + 48) instanceof HTMLCanvasElement,
    );
    const gap = document.elementFromPoint(bar.right - 35, deck.top + 24);
    return {
      open, above,
      emptyWidth: bar.right - deck.right,
      live: gap instanceof HTMLCanvasElement,
      scroll: root.scrollHeight - root.clientHeight,
      x: deck.x, y: deck.y,
    };
  });
}

for (const viewport of [{ width: 800, height: 600 }, { width: 1056, height: 720 }]) {
  test(`compact commands at ${viewport.width} expose live ground beside short cards`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-command="build-house"]')).toBeVisible();
    const villager = await compactBar(page);
    expect(villager.open, 'ground above both cards').toBeGreaterThanOrEqual(54);
    expect(villager.above).toBe(true);
    expect(villager.emptyWidth).toBeGreaterThan(100);
    expect(villager.live).toBe(true);
    expect(villager.scroll).toBe(0);
    await game.clickBuildCommand(page, 'house');
    await expect(page.locator('[data-placement-status]')).toBeVisible();
    expect(await compactBar(page)).toEqual(villager);
    await page.keyboard.press('Escape');
    expect(await game.selectOwnedUnitDirect(page, 1, 'scout')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Scout Cavalry');
    const scout = await compactBar(page);
    expect(scout.open).toBeGreaterThanOrEqual(54);
    expect(scout).toMatchObject({ above: true, live: true, scroll: 0, x: villager.x });

    expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
    const train = page.locator('[data-command="train-villager"]');
    await expect(train).toBeVisible();
    const origin = await train.boundingBox();
    await train.click();
    await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(1));
    await expect(page.locator('[data-selection-queue-list]')).toBeVisible();
    expect(await train.boundingBox()).toEqual(origin);
  });
}

test('a long placement title stays inside the card and leaves the tabs reachable', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  // This base has the Blacksmith needed to place another Siege Workshop.
  await game.waitForPausedBootWithSeed(page, 'siege-workshop-fixture');
  expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
  const military = page.locator('button[data-build-page="military"]');
  await military.click();
  const command = page.locator('[data-command="build-siege-workshop"]');
  await expect(command).toBeVisible();
  const origin = await command.boundingBox();
  await command.click();
  const mode = page.locator('[data-placement-mode]');
  await expect(mode).toHaveText('Placing: Siege Workshop');
  // Let the intentional one-pixel hover lift settle before measuring.
  await page.mouse.move(400, 300);
  await expect.poll(() => command.boundingBox()).toEqual(origin);
  const fit = await mode.evaluate(label => {
    const group = label.closest('[data-command-group]')!;
    const tabs = group.querySelector('.hud-build-pages')!.getBoundingClientRect();
    const status = label.parentElement!;
    const box = label.getBoundingClientRect();
    return {
      beside: box.left >= tabs.right,
      inside: box.right <= group.getBoundingClientRect().right,
      overflow: status.scrollWidth - status.clientWidth,
    };
  });
  expect(fit).toEqual({ beside: true, inside: true, overflow: 0 });
  await page.locator('button[data-build-page="economic"]').click();
  await expect(page.locator('[data-command="build-house"]')).toBeVisible();
});
