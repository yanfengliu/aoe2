import { test, expect, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

// Hold the cursor still. A locator click would follow the button as it moves.
function buttons(page: Page) {
  return page.locator('[data-command-deck]').evaluate(deck =>
    Object.fromEntries([...deck.querySelectorAll<HTMLElement>('[data-command]')].map(button => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return [button.dataset.command!, [x, y, width, height]];
    })));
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
