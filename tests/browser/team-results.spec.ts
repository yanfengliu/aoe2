import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

for (const [seed, ticks, owners] of [
  ['allied-wonder-tie-fixture', 100, ['Player 1 (you)', 'Player 2']],
  ['split-relic-race-fixture', 120, ['Player 2', 'Player 3']],
] as const) {
  test(`the dialog and the map name both winners for ${seed}`, async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, seed);
    await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n), ticks);
    const line = 'Winners: ' + owners.join(' and ');
    const dialog = page.locator('[data-hud="match-result"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-hud="match-result-winner"]')).toHaveText(line);
    const scores = (which: string) =>
      page.locator(`[data-hud="match-${which}-score"][data-match-result-winner="true"]`)
        .evaluateAll(rows => rows.map(row => row.firstChild!.textContent!.trim()));
    expect(await scores('result')).toEqual(owners);
    for (const [width, height] of [[640, 480], [800, 600], [1280, 720], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      const panel = dialog.locator('.hud-match-result__panel');
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1),
        `both names, all scores and the close button fit at ${width}×${height}`).toBe(true);
      await expect(dialog.locator('[data-hud="match-result-dismiss"]')).toBeInViewport();
    }
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-hud="match-summary-winner"]')).toHaveText(line);
    expect(await scores('summary')).toEqual(owners);
  });
}
