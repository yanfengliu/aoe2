import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test('click an occupant to send only that Villager out and G to empty the shelter', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await page.keyboard.press('b');
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(150, 100); });
  const row = page.getByRole('group', { name: 'Garrisoned units' });
  const icons = row.getByRole('button');
  await expect(icons).toHaveCount(3);
  await expect(icons.first()).toHaveAccessibleName(/Ungarrison Villager/);
  await expect(icons.first().locator('.hud-portrait')).toBeVisible();
  await expect(icons.first().locator('[data-selection-member-hp]')).toBeVisible();
  await icons.first().hover();
  const tooltip = page.locator('[data-hud="tooltip"]');
  await expect(tooltip).toContainText('Ungarrison Villager');
  await expect(tooltip).toContainText('Shift');
  const id = Number(await icons.first().getAttribute('data-selection-member'));
  await icons.first().click();
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
  await expect(icons).toHaveCount(2);
  await expect(row.locator(`[data-selection-member="${id}"]`)).toHaveCount(0);
  await game.expectSelectionDetail(page, 'inventory', '2 / 15 garrisoned');
  await game.expectSelectionDetail(page, 'attack', '5');
  await page.keyboard.press('g');
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1, 100); });
  await expect(icons).toHaveCount(0);
  await game.expectSelectionDetail(page, 'inventory', '0 / 15 garrisoned');
  await game.expectSelectionDetailAbsent(page, 'attack');
});

for (const width of [640, 1120, 1121, 1920]) {
  test('holding Ctrl over a portrait leaves new arrivals inside at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 640 ? 560 : width === 1920 ? 1080 : 720 });
    await game.waitForPausedBootWithSeed(page, 'shared-gathering-berry-bush-fixture');
    await page.keyboard.press('h');
    await page.keyboard.press('b');
    const advance = (ticks: number) => page.evaluate(n => { window.__AOE2_TEST__!.stepTicks(n, 100); }, ticks);
    await advance(28);
    const icons = page.getByRole('group', { name: 'Garrisoned units' }).getByRole('button');
    const ids = () => icons.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-selection-member')));
    await expect(icons).toHaveCount(3);
    // Neither idle state may cover the roster. Check outright overlap
    // too, as a transparent button can let a click pass and hide the art.
    const checkRow = async () => {
      const row = (await page.locator('.hud-garrison').boundingBox())!;
      const idle = (await page.locator('[data-hud="idle-villager-bell"]').boundingBox())!;
      expect(row.x).toBeGreaterThanOrEqual(idle.x + idle.width + 8);
      expect(row.x + row.width).toBeLessThanOrEqual(width - 8);
      const hidden = await icons.evaluateAll(faces => faces.filter(face => {
        const r = face.getBoundingClientRect();
        return !face.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).map(face => face.getAttribute('data-selection-member')));
      expect(hidden).toEqual([]);
    };
    await checkRow();
    const initial = await ids();
    await icons.first().hover();
    await page.keyboard.down('Control');
    await page.mouse.down();
    try {
      await advance(12);
      const occupants = (await game.getSelectionState(page)).garrison!.occupants;
      expect(occupants).toHaveLength(5);
      expect(await ids()).toEqual(initial);
      await page.mouse.up();
      await advance(1);
      await expect(icons).toHaveCount(3);
      await checkRow();
      expect(await ids()).toEqual([initial[0], ...occupants.slice(3).map(member => String(member.ref.id))]);
    } finally {
      await page.keyboard.up('Control');
    }
  });
}
