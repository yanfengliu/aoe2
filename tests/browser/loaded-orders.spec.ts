import { expect, test } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

for (const [manualPause, fromReplay] of [[false, false], [true, false], [false, true]]) {
  test(`a restored order waits for the player and is recorded once, F3 initially ${manualPause}, replay ${fromReplay}`, async ({ page }) => {
    await game.waitForBoot(page);
    // In the first case only the test holds the old bridge. Its pause must
    // not carry to the new world. A real player pause belongs to both.
    if (manualPause) await page.keyboard.press('F3');
    else await page.evaluate(() => window.__AOE2_TEST__!.setPaused(true));
    if (fromReplay) await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(10); });
    await page.keyboard.press('h');
    await page.locator('[data-command="train-villager"]').click();
    const saved = await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      const { tick, pendingHumanCommands } = api.getDebugSnapshot();
      const home = api.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
      return { tick, pendingHumanCommands, home: home.id };
    });
    expect(saved.pendingHumanCommands).toBe(1);

    await page.keyboard.press('Escape');
    await page.locator('[data-hud="save-button"]').click();
    if (fromReplay) {
      await page.locator('[data-hud="replay-load-button"]').click();
      await page.getByTestId('replay-load-live-confirm').click();
      await expect(page.getByTestId('timeline-panel')).toBeVisible();
      await page.locator('[data-hud="menu-button"]').click();
    }
    await page.locator('[data-hud="load-button"]').click();
    await page.locator('[data-hud="load-confirm"]').click();
    await expect(page.locator('[data-hud="toast-container"]')).toContainText(/loaded/i);
    await expect(page.locator('[data-hud="game-menu"]')).toBeVisible();

    const checkHeld = async () => {
      const loaded = await page.evaluate((home) => {
        const response = window.advanceTime!(300);
        const api = window.__AOE2_TEST__!;
        const { tick, pendingHumanCommands } = api.getDebugSnapshot();
        const bundle = api.agent.getRecorderBundle();
        return {
          tick, pendingHumanCommands, start: bundle.metadata.startTick,
          orders: bundle.commands.filter(c => c.type === 'queue.train' && (c.data as { buildingId: number }).buildingId === home).length, response,
        };
      }, saved.home);
      expect(loaded).toMatchObject({
        tick: saved.tick, start: saved.tick, orders: 0, pendingHumanCommands: 1,
        response: { ticksAdvanced: 0, refusedBecause: 'paused' },
      });
    };
    await expect(page.getByTestId('timeline-panel')).toBeHidden();
    await checkHeld();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-hud="game-menu"]')).toBeHidden();
    await expect(page.locator('[data-hud="menu-button"]')).toBeFocused();
    await expect(page.locator('[data-hud="tooltip"]')).toHaveAttribute('data-hud-tooltip-active', 'false');
    if (manualPause) {
      await checkHeld();
      await page.keyboard.press('F3');
    }

    await page.waitForFunction((tick) => window.__AOE2_TEST__!.getHudState().tick >= tick + 2, saved.tick);
    const result = await page.evaluate((home) => {
      const api = window.__AOE2_TEST__!;
      const orders = api.agent.getRecorderBundle().commands.filter(c =>
        c.type === 'queue.train' && (c.data as { buildingId: number }).buildingId === home);
      return { ticks: orders.map(c => c.submissionTick), pending: api.getDebugSnapshot().pendingHumanCommands };
    }, saved.home);
    expect(result).toEqual({ ticks: [saved.tick], pending: 0 });
  });
}

test('the playtest file includes the last live step between regular checkpoints', async ({ page }) => {
  await game.waitForBoot(page);
  const end = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.setPaused(true);
    api.advanceTicks(3);
    const { metadata, snapshots } = api.agent.getRecorderBundle();
    return { current: api.getHudState().tick, recorded: metadata.endTick, last: snapshots.at(-1)?.tick };
  });
  expect(end.recorded).toBe(end.current);
  expect(end.last).toBe(end.current);
});
