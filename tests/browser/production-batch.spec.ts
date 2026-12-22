import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function open(page: Page, seed: string) {
  await game.waitForPausedBootWithSeed(page, seed);
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  return page.locator('[data-command="train-villager"]');
}

async function oneTick(page: Page) {
  await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(1));
  await game.waitForRenderedFrames(page, 2);
}

test('Shift-click uses the food actually left and never spends it before resume', async ({ page }) => {
  const train = await open(page, 'aoe2-prototype');
  await train.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText(/Shift\s*Train up to 5 at once/);
  const button = await train.elementHandle();
  await train.click();
  await train.click({ modifiers: ['Shift'] });
  await expect(page.locator('[data-selection-activity]')).toHaveText('Next · Villager');
  expect(await button!.evaluate(el => el.isConnected)).toBe(true);
  await expect(page.locator('[data-selection-queue-list]')).toHaveCount(0);
  await expect(page.locator('[data-queue-pending]')).toHaveText('4 pending');
  await expect(page.locator('[data-queue-capacity]')).toHaveText(/4\s*\/\s*15/);
  await oneTick(page);
  await expect(page.locator('[data-queue-capacity]')).toHaveText(/4\s*\/\s*15/);
  await expect(page.locator('[data-queue-entry="villager"]')).toHaveAttribute('data-queue-stack-count', '4');
  await expect(train).toHaveAttribute('data-command-reason', /food/i);
  await train.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText(/Not enough food/i);
  await expect(page.locator('.hud-tooltip__batch')).toHaveCount(0);
});

test('menu and reference panels keep both plain and shifted production keys out of the match', async ({ page }) => {
  await open(page, 'blacksmith-progression-fixture');
  const flag = (await game.getSelectionState(page)).rallyPoint;
  for (const key of ['Escape', 'F1', 'F4']) {
    await page.keyboard.press(key);
    await page.keyboard.press('Alt+t');
    expect((await game.getSelectionState(page)).rallyPoint).toEqual(flag);
    await page.keyboard.press('q');
    await page.keyboard.press('Shift+q');
    if (key === 'F4') {
      // The civ search is focused. Escape can clear the entered text.
      await page.locator('[data-hud="civ-compendium-close"]').click();
    } else {
      await page.keyboard.press('Escape');
    }
  }
  await page.keyboard.press('Shift+a');
  await oneTick(page);
  expect((await game.getSelectionState(page)).queue).toHaveLength(0);
  await page.keyboard.press('q');
  await oneTick(page);
  expect((await game.getSelectionState(page)).queue).toHaveLength(1);
});

test('a pending technology takes the last place before resume, without a false progress bar', async ({ page }) => {
  const train = await open(page, 'blacksmith-progression-fixture');
  for (const order of ['Shift+q', 'Shift+q', 'q', 'q', 'q', 'q']) await page.keyboard.press(order);
  await oneTick(page);
  await expect(page.locator('[data-queue-capacity]')).toHaveText(/14\s*\/\s*15/);
  await page.locator('[data-command="research-loom"]').click();
  await expect(page.locator('[data-queue-capacity]')).toHaveText(/15\s*\/\s*15/);
  await expect(page.locator('[data-queue-capacity]')).toHaveAttribute('aria-label', /14.+1 pending/);
  await expect(page.locator('[data-queue-entry="loom"]')).toHaveCount(0);
  await expect(train).toHaveAttribute('data-command-reason', /queue is full/i);
  await train.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText(/queue is full/i);
  await expect(page.locator('.hud-tooltip__batch')).toHaveCount(0);
  await oneTick(page);
  await expect(page.locator('[data-queue-entry="loom"]')).toHaveCount(1);
  await expect(page.locator('[data-queue-capacity]')).not.toHaveAttribute('aria-label', /pending/);
});

for (const width of [640, 800, 1121, 1366, 1920]) {
  test(`mixed Shift orders at ${width}px keep their stack count and the train button in place`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 1000 ? 600 : 768 });
    const train = await open(page, 'blacksmith-progression-fixture');
    const start = await train.boundingBox();
    expect(start).toBeTruthy();
    await page.keyboard.press('Shift+q');
    await page.locator('[data-command="research-loom"]').click();
    await train.click({ modifiers: ['Shift'] });
    await page.keyboard.press('Shift+q');
    await expect(page.locator('[data-queue-pending]')).toHaveText('15 pending');
    await expect(page.locator('[data-queue-capacity]')).toHaveAttribute('data-tooltip', /Villager ×5.*Loom.*Villager ×9/);
    await expect(page.locator('[data-queue-capacity]')).toBeInViewport({ ratio: 1 });
    const holding = await train.boundingBox();
    expect(Math.abs(holding!.x - start!.x)).toBeLessThan(1);
    expect(Math.abs(holding!.y - start!.y)).toBeLessThan(1);
    await oneTick(page);
    await expect(page.locator('[data-queue-capacity]')).toHaveText(/15\s*\/\s*15/);
    await expect(page.locator('[data-queue-capacity]')).toHaveAttribute('data-full', 'true');
    await expect(train).toHaveAttribute('data-command-reason', /queue is full/i);
    await expect(page.locator('[data-queue-entry]')).toHaveCount(3);
    expect(await page.locator('[data-queue-entry]').evaluateAll(shown => shown.map(el =>
      [el.getAttribute('data-queue-entry'), el.getAttribute('data-queue-stack-count')]))).toEqual([
      ['villager', '5'], ['loom', '1'], ['villager', '9'],
    ]);
    for (const node of [page.locator('[data-queue-capacity]'), ...await page.locator('[data-queue-entry]').all()]) {
      await expect(node).toBeInViewport({ ratio: 1 });
      expect(await node.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      })).toBe(true);
    }
    const end = await train.boundingBox();
    expect(Math.abs(end!.x - start!.x)).toBeLessThan(1);
    expect(Math.abs(end!.y - start!.y)).toBeLessThan(1);
    await page.keyboard.press('Shift+q');
    await oneTick(page);
    expect((await game.getSelectionState(page)).queue).toHaveLength(15);
  });
}
