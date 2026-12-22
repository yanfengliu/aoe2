import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

// The game starts muted (spec §14.5; the owner, 2026-11-05: "I dont want the
// game to be making any sound", then "Yes, start muted"). A page in a browser
// profile with no preference hears nothing until they enable Sound in Settings.
// Check the accessible name, keyboard activation, mouse hit and stored choice on the default
// map at boot. Whether a cue sounds, for each stored value and for a storage
// that throws, is tests/ui/gameAudio.test.ts. The suite runs headless, where
// Playwright starts Chromium with --mute-audio, so nothing here listens, and
// the click that turns the sound on plays nothing anyone hears.

const MUTED_KEY = 'aoe2.audio.muted';

function storedChoice(page: Page): Promise<string | null> {
  return page.evaluate((key) => window.localStorage.getItem(key), MUTED_KEY);
}

test('a fresh page starts muted and remembers Sound across closing the menu and reloading', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const toggle = page.locator('[data-hud="game-menu"] [data-hud="menu-sound"]');
  await expect(page.locator('[data-hud="audio-mute"]')).toHaveCount(0);
  await expect(toggle).toBeHidden();
  await page.keyboard.press('Escape');
  expect(await storedChoice(page), 'a fresh profile already held a choice').toBeNull();
  await expect(toggle).toHaveAccessibleName('Sound off');

  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveCSS('outline-width', '2px');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveAccessibleName('Sound on');
  expect(await storedChoice(page), 'turning the sound on was not remembered').toBe('0');

  await page.keyboard.press('Escape');
  await expect(toggle).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => window.__AOE2_TEST__?.isBooted() === true);
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveAccessibleName('Sound on');
  expect(await storedChoice(page)).toBe('0');
});
