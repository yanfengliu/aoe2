import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

for (const size of [{ width: 800, height: 600 }, { width: 1280, height: 720 }]) {
  test(`the ${size.width}px menu controls sound and music independently without leaving the match`, async ({ page }) => {
    await page.setViewportSize(size);
    // Observe the browser's real audio graph without capturing the desktop.
    await page.addInitScript(() => {
      const original = AudioContext.prototype.createConvolver;
      AudioContext.prototype.createConvolver = function () {
        document.documentElement.dataset.hall = this.state;
        this.addEventListener('statechange', () => { document.documentElement.dataset.hall = this.state; });
        return original.call(this);
      };
    });
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    const graph = page.locator('html');
    const menu = page.locator('[data-hud="game-menu"]');
    const master = menu.getByRole('button', { name: /^Sound (on|off)$/ });
    const level = menu.getByRole('slider', { name: 'Music volume' });
    await expect(page.locator('[data-hud="audio-mute"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(master).toHaveAccessibleName('Sound off');
    await expect(level).toHaveValue('60');
    for (const target of [master, level]) {
      const box = await target.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.y + box!.height).toBeLessThan(size.height - 84);
    }
    await level.focus();
    await page.keyboard.press('Home');
    await expect(level).toHaveAttribute('aria-valuetext', 'Off');
    await master.click();
    await expect(master).toHaveAccessibleName('Sound on');
    await expect(master).toHaveAttribute('aria-pressed', 'true');
    await expect(graph).not.toHaveAttribute('data-hall');
    await level.focus();
    await page.keyboard.press('ArrowRight');
    await expect(level).toHaveValue('1');
    await expect(graph).toHaveAttribute('data-hall', 'running');
    await level.click();
    await expect.poll(async () => Number(await level.inputValue())).toBeCloseTo(50, -1);
    const value = await level.inputValue();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(graph).toHaveAttribute('data-hall', 'running');
    await page.keyboard.press('Escape');
    await expect(master).toHaveAccessibleName('Sound on');
    await master.click();
    await expect(master).toHaveAttribute('aria-pressed', 'false');
    await expect(graph).toHaveAttribute('data-hall', 'closed');
    await page.reload();
    await page.waitForFunction(() => window.__AOE2_TEST__?.isBooted() === true);
    await page.keyboard.press('Escape');
    await expect(master).toHaveAccessibleName('Sound off');
    await expect(level).toHaveValue(value);
    await expect(graph).not.toHaveAttribute('data-hall');
    await master.click();
    await expect(graph).toHaveAttribute('data-hall', 'running');
  });
}
