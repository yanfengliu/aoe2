import { expect, test } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

// Exercise both ways to arm the order and the same final click.
test.describe('attack-move interaction', () => {
  for (const method of ['R', 'picture']) {
    test(method + ' followed by a map click issues attack-move', async ({ page }) => {
      await game.waitForBoot(page);

      // Select the Scout Cavalry so there is something to command. Until work
      // 142 M2a this was a villager; DE gives a villager no attack-move (Attack
      // Move is in hotkeys.json's "Military Units" group) and its A is now its
      // card's key. Until work 142 M2b-1 the key was A; DE's ATTACK_MOVE is R,
      // and a soldier's A is its Aggressive stance.
      const selected = await page.evaluate(() => {
        const api = window.__AOE2_TEST__!;
        const unit = api.getEconomyState().units.find(
          (u) => u.owner === 1 && u.unitType === 'scout',
        );
        if (!unit) return null;
        api.selectEntityAtCell(unit.x, unit.y);
        return { id: unit.id, x: unit.x, y: unit.y };
      });
      expect(selected).not.toBeNull();

      if (method === 'picture') await page.locator('[data-command="attack-move"]').click();
      else await page.keyboard.press('r');
      // Click somewhere on the world canvas; the armed order consumes it.
      const canvas = page.locator('#game-root > canvas').first();
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      // Click OPEN WORLD: the selection panel is wide enough to swallow a click
      // in the lower-right half, which silently produces no order at all.
      await page.mouse.click(box!.x + box!.width * 0.35, box!.y + box!.height * 0.38);

      await page.evaluate(() => {
        window.__AOE2_TEST__!.advanceTicks(3);
      });

      const orderType = await page.evaluate((unitId) => {
        const paths = window.__AOE2_TEST__!.getDebugSnapshot().unitPaths;
        return paths.find((entry) => entry.id === unitId)?.commandType ?? null;
      }, selected!.id);

      expect(orderType).toBe('attack-move');
    });
  }
});
