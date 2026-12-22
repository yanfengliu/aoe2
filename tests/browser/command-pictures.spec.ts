import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function checkPictures(page: Page) {
  const problems = await page.locator('[data-command-deck]').evaluate(deck => {
    const issues: string[] = [];
    const visible = (node: Element) => {
      const r = node.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && getComputedStyle(node).visibility !== 'hidden';
    };
    for (const label of deck.querySelectorAll('.hud-command-label,.hud-command-group__title,.hud-command-group__count,.hud-build-page-tab__label')) {
      if (visible(label)) issues.push('visible label ' + label.textContent);
    }
    for (const button of deck.querySelectorAll('button')) {
      const name = button.getAttribute('aria-label');
      const {width, height} = button.getBoundingClientRect();
      if (!name || !button.getAttribute('data-tooltip')?.trim()) issues.push('missing name or help');
      if (!Array.from(button.querySelectorAll('svg,.hud-portrait')).some(visible)) issues.push('no picture ' + name);
      if (Math.abs(width - height) > 1) issues.push('not square ' + name);
    }
    return issues;
  });
  expect(problems).toEqual([]);
}

test('Town Center shows pictures with hover help and keyboard hints, including locked advances', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
  const card = page.locator('[data-command="train-villager"]');
  await expect(card).toBeVisible();
  await checkPictures(page);
  const tip = page.locator('[data-hud="tooltip"]');
  const bell = page.locator('[data-command="action-ring-town-bell"]');
  await bell.hover();
  await expect(tip.locator('strong')).toHaveText('Ring Town Bell');
  await expect(tip).toContainText('nearest shelter');
  await expect(tip.locator('kbd')).toHaveAttribute('data-key', 'B');
  await card.hover();
  await expect(tip).toContainText('Villager');
  await expect(tip).toContainText('50 food');
  await expect(tip.locator('kbd[data-key]')).toHaveAttribute('data-key', 'Q');
  await expect(tip.locator('.hud-tooltip__batch kbd')).toHaveText('Shift');
  await expect(tip.locator('.hud-tooltip__batch')).toContainText('Train up to 5 at once');
  await page.locator('[data-command="research-feudal-age"]').hover();
  await expect(tip).toContainText('Feudal Age');
  await expect(tip).toContainText('Dark Age buildings');
  await page.mouse.move(350, 230);
  await expect(tip).toHaveAttribute('aria-hidden', 'true');
  await page.keyboard.press('Tab');
  await bell.focus();
  await expect(tip.locator('strong')).toHaveText('Ring Town Bell');
  await page.locator('[data-command="research-loom"]').focus();
  await expect(tip).toContainText('Loom');
  await expect(tip.locator('kbd')).toHaveAttribute('data-key', 'A');
});

for (const [seed, type] of [
  ['imperial-blacksmith-fixture', 'blacksmith'], ['trade-route-fixture', 'market'],
  ['aoe2-prototype', 'villager'], ['imperial-castle-fixture', 'castle'],
] as const) {
  test(type + ' has picture commands at both desktop widths', async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, seed);
    expect(type === 'villager' ? await game.selectOwnedUnitDirect(page, 1, type) : await game.selectOwnedBuildingDirect(page, 1, type)).toBe(true);
    await expect(page.locator('[data-command-deck]')).toBeVisible();
    if (type === 'market') {
      const tip = page.locator('[data-hud="tooltip"]');
      const buy = page.locator('[data-command="market-buy-food"]');
      await buy.hover();
      await expect(tip.locator('strong')).toHaveText('Buy Food');
      await expect(tip.locator('kbd')).toHaveAttribute('data-key', 'C');
      await expect(tip).toContainText('Trade 130 gold for 100 food.');
      // A key badge must not strand the unit of a short exchange on a third line.
      const lines = await tip.locator('strong').evaluate(title => {
        const body = title.nextSibling as Text;
        const range = new Range();
        range.setStart(body, 1);
        range.setEnd(body, body.length);
        return range.getClientRects().length;
      });
      expect(lines).toBe(1);
      await buy.click();
      await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(1, 100); });
      await expect(tip).toContainText('Trade 134 gold for 100 food.');
      await page.locator('[data-command="market-sell-food"]').hover();
      await expect(tip.locator('strong')).toHaveText('Sell Food');
      await expect(tip).toContainText('Trade 100 food for 72 gold.');
    }
    if (type === 'villager') {
      await page.locator('[data-command="build-house"]').hover();
      await expect(page.locator('[data-hud="tooltip"] kbd')).toHaveAttribute('data-key', 'Q Q');
    }
    for (const width of [640, 1280]) {
      await page.setViewportSize({width, height: width === 640 ? 560 : 720});
      await checkPictures(page);
    }
  });
}

test('the upgrade mark leaves the horse and the ship bow clear at play size', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'building-card-keys-fixture');
  for (const building of ['stable', 'dock'] as const) {
    expect(await game.selectOwnedBuildingDirect(page, 1, building)).toBe(true);
    await expect(page.locator('.hud-promotion').first()).toBeVisible();
    for (const width of [800, 1280]) {
      await page.setViewportSize({ width, height: width === 800 ? 600 : 720 });
      const marks = await page.locator('.hud-promotion').evaluateAll(tiles => tiles.map(tile => {
        const badge = getComputedStyle(tile, '::after');
        const box = tile.getBoundingClientRect();
        return {
          height: parseFloat(badge.height) / box.height,
          bottom: (parseFloat(badge.top) + parseFloat(badge.height)) / box.height,
        };
      }));
      for (const mark of marks) {
        expect(mark.height).toBeGreaterThan(.25);
        expect(mark.bottom).toBeLessThan(.4);
      }
      await checkPictures(page);
    }
  }
});
