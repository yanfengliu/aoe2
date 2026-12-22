import { test, expect, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

// Hold the cursor still. A locator click would follow the button as it moves.
function buttons(page: Page) {
  // Read the mounted card in one task. A locator resolved just before a
  // roster redraw holds a detached deck with zero rectangles for every key.
  return page.evaluate(() => {
    const deck = document.querySelector('[data-command-deck]');
    if (!deck) throw new Error('The Town Center card disappeared');
    return Object.fromEntries([...deck.querySelectorAll<HTMLElement>('[data-command]')].map(button => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return [button.dataset.command!, [x, y, width, height]];
    }));
  });
}
for (const width of [640, 800, 1120, 1121, 1280, 1920]) {
  test('the first and last Villager through the gate do not shift the controls at ' + width, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: width === 640 ? 560 : width <= 800 ? 600 : width <= 1280 ? 720 : 1080 });
    await game.waitForPausedBootWithSeed(page, 'town-center-defense-fixture');
    await page.keyboard.press('h');
    const train = page.locator('[data-command="train-villager"]');
    await expect(train).toBeVisible();
    const initial = await buttons(page);
    const [x, y, w, h] = initial['train-villager']!;
    const step = async (n: number) => page.evaluate(t => { window.__AOE2_TEST__!.stepTicks(t, 100); }, n);
    await page.keyboard.press('b');
    await step(1);
    await game.waitForRenderedFrames(page, 1);
    const incoming = await buttons(page);
    await step(20);
    await game.expectSelectionDetail(page, 'inventory', '1 / 15 garrisoned');
    const inside = await buttons(page);
    for (const [key, box] of Object.entries(initial)) {
      expect.soft(incoming[key], key + ' while walking').toEqual(box);
      expect.soft(inside[key], key + ' after entry').toEqual(box);
    }
    await page.mouse.click(x! + w! / 2, y! + h! / 2);
    await step(1);
    expect.soft((await game.getSelectionState(page)).queue.length).toBe(1);
    await page.keyboard.press('g');
    await step(1);
    await game.expectSelectionDetail(page, 'inventory', '0 / 15 garrisoned');
    const released = await buttons(page);
    for (const [key, box] of Object.entries(initial)) expect.soft(released[key], key + ' after release').toEqual(box);
  });
}

test('a real press spanning a garrison change trains exactly one Villager', async ({ page }) => {
  await page.setViewportSize({ width: 1121, height: 720 });
  await game.waitForPausedBootWithSeed(page, 'town-center-defense-fixture');
  await page.keyboard.press('h');
  await expect(page.locator('[data-command="train-villager"]')).toBeVisible();
  const [x, y, width, height] = (await buttons(page))['train-villager']!;
  await page.keyboard.press('b');
  await page.mouse.move(x! + width! / 2, y! + height! / 2);
  await page.mouse.down();
  try {
    await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(21, 100); });
    await game.waitForRenderedFrames(page, 2);
  } finally {
    await page.mouse.up();
  }
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
  await game.expectSelectionDetail(page, 'inventory', '1 / 15 garrisoned');
  expect((await game.getSelectionState(page)).queue).toHaveLength(1);
});
