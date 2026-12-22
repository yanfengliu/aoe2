// The top bar's Wonder/Relic timer states a Definitive Edition countdown (work 132).
//
// A countdown opens at DE's length for the players seated (spec section 4.3):
// 200 years on a two-player map, which are 16:40 of game time, and 300 on a
// six-player one, 25:00. The chip shows the time left; hovering it, with the
// real mouse, states the years left, and keeps stating them as the countdown
// runs under the resting pointer. The fixtures open a Wonder at seeding and
// a Relic on the first tick with no override, so this reads the rule's own
// length through the real page. The sim is paused and stepped by whole ticks, so
// the text is exact.
//
// Keep the live timer and the paused clock visible at every font and padding change.
// The menu stays fixed as the last chip appears.
import { expect, test } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

test.describe('the Wonder/Relic timer in the top bar', () => {
  for (const [seed, ticks, relation, kind, time] of [
    ['wonder-owner-after-conversion-fixture', 100, 'enemy', 'Wonder', '08:10'],
    ['allied-wonder-tie-fixture', 0, 'ally', 'Wonder', '00:10'],
    ['split-relic-race-fixture', 20, 'enemy', 'Relic', '00:10'],
  ] as const) {
    test(`identifies the leading ${relation} ${kind} and how to respond at desktop sizes`, async ({ page }) => {
      await game.waitForPausedBootWithSeed(page, seed);
      if (ticks) await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n), ticks);
      const chip = page.locator('[data-hud="countdown-chip"]');
      await expect(chip).toHaveAttribute('data-hud-countdown-active', 'true');
      await expect(chip).toHaveAttribute('data-hud-countdown-relation', relation);
      await expect(chip).toHaveAttribute('data-hud-countdown-owner', '2');
      await expect(chip).toHaveAttribute('data-hud-countdown-kind', kind.toLowerCase());
      const name = chip.locator('[data-hud="countdown-label"]');
      await expect(name).toHaveText(`P2 ${kind}`);
      await expect(chip.locator('[data-hud="countdown-value"]')).toHaveText(time);
      await page.evaluate(async () => { await document.fonts.ready; });
      for (const width of [640, 701, 800, 960, 1280]) {
        await page.setViewportSize({ width, height: 600 });
        expect(await name.evaluate(node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect = range.getBoundingClientRect();
          const cell = node.closest('.hud-chip')!.getBoundingClientRect();
          return rect.width > 0 && rect.left >= cell.left - 1 && rect.right <= cell.right + 1
            && node.scrollWidth <= node.clientWidth + 1 && cell.top >= 0 && cell.bottom <= window.innerHeight;
        }), `the full label is legible at ${width}px`).toBe(true);
      }
      await chip.hover();
      const tip = page.locator('[data-hud="tooltip"]');
      await expect(tip).toContainText(new RegExp(`${relation}.*player 2`, 'i'));
      if (relation === 'enemy') await expect(tip).toContainText(kind === 'Wonder' ? /destroy.*wonder/i : /monastery/i);
      if (relation === 'ally') {
        await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(100));
        await expect(page.locator('[data-hud="match-summary-win-condition"]')).toHaveText('Wonder Victory');
        await expect(chip).toHaveAttribute('data-hud-countdown-active', 'false');
        for (const key of ['kind', 'owner', 'relation']) {
          await expect(chip).not.toHaveAttribute(`data-hud-countdown-${key}`);
        }
      }
    });
  }


  test('states a fresh 200-year Wonder countdown as time, and its years on hover', async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'wonder-default-clock-2p-fixture');
    // 100 ticks, 10 seconds of game time: 9,900 of the 10,000 ticks are left.
    await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(100, 100));
    const chip = page.locator('[data-hud="countdown-chip"]');
    await expect(chip).toHaveAttribute('data-hud-countdown-active', 'true');
    await expect(chip.locator('[data-hud="countdown-label"]')).toHaveText('Wonder');
    await expect(chip.locator('[data-hud="countdown-value"]')).toHaveText('16:30');
    await expect(chip).toHaveAttribute('data-hud-countdown-years', '198');

    await chip.hover();
    const tooltip = page.locator('[data-hud="tooltip"]');
    await expect(tooltip).toHaveAttribute('data-hud-tooltip-active', 'true');
    await expect(tooltip).toContainText('Wonder victory in 198 years (16:30 of game time)');

    // The pointer stays on the chip while 5 more seconds of game time pass: the
    // tooltip follows the chip's time and years rather than keeping the first.
    await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(50, 100));
    await expect(chip.locator('[data-hud="countdown-value"]')).toHaveText('16:25');
    await expect(tooltip).toContainText('Wonder victory in 197 years (16:25 of game time)');
  });

  test('shows a live countdown beside the paused clock at compact and desktop widths', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await game.waitForBootWithSeed(page, 'wonder-default-clock-2p-fixture');
    await expect(page.locator('[data-hud="countdown-chip"]')).toBeVisible();
    await page.keyboard.press('F3');
    const strip = page.locator('[data-hud="chips"]');
    await expect(strip.locator('[data-hud-chip="time"] .hud-label')).toHaveText('Paused');
    await expect(strip.locator('[data-hud="speed"]')).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    for (const width of [640, 700, 701, 727, 728, 799, 800, 869, 870, 959, 960, 1280]) {
      await page.setViewportSize({ width, height: 600 });
      const snapshot = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>('[data-hud="chips"]')!;
        const icons = Array.from(el.querySelectorAll('.hud-chip:has(.hud-resource-readout) .hud-chip-glyph'));
        const values = Array.from(el.querySelectorAll<HTMLElement>('.hud-value'));
        const menuRect = document.querySelector<HTMLElement>('[data-hud="menu-button"]')?.getBoundingClientRect() ?? null;
        const countdownRect = el.querySelector<HTMLElement>('[data-hud="countdown-value"]')?.getBoundingClientRect() ?? null;
        const crowded = Array.from(el.querySelectorAll('.hud-chip')).filter(chip => {
          const label = chip.querySelector('.hud-label')!.getBoundingClientRect();
          const extra = chip.querySelector('.hud-resource-workers, .hud-game-speed')?.getBoundingClientRect();
          return extra && extra.width > 0 && (label.right + 2 > extra.left || extra.right > chip.getBoundingClientRect().right);
        }).map(chip => chip.getAttribute('data-hud-chip'));
        const stripRect = el.getBoundingClientRect();
        return {
          overflow: el.scrollWidth - el.clientWidth,
          height: stripRect.height,
          width: stripRect.width,
          icon: Math.min(...icons.map(icon => icon.getBoundingClientRect().width)),
          clipped: values.filter(value => value.scrollWidth > value.clientWidth).map(value => value.dataset.hud),
          menuRight: menuRect ? menuRect.x + menuRect.width : null,
          countdownInViewport: countdownRect !== null
            && countdownRect.left >= 0 && countdownRect.top >= 0
            && countdownRect.right <= window.innerWidth && countdownRect.bottom <= window.innerHeight,
          crowded,
        };
      });
      expect(snapshot.overflow, `show both clocks at ${width}px`).toBe(0);
      expect.soft(snapshot.height, `compact strip at ${width}`).toBeLessThanOrEqual(48);
      expect.soft(snapshot.clipped, `totals and time at ${width}`).toEqual([]);
      if (width >= 960) {
        expect.soft(snapshot.icon).toBeGreaterThanOrEqual(20);
        expect.soft(snapshot.width).toBeLessThanOrEqual(800);
      }
      expect(snapshot.menuRight).not.toBeNull();
      expect(snapshot.menuRight!).toBeLessThanOrEqual(width);
      expect(snapshot.countdownInViewport, `countdown value in viewport at ${width}px`).toBe(true);
      expect.soft(snapshot.crowded, `separate the counters at ${width}px`).toEqual([]);
    }
  });

  test('states a six-player Relic countdown at 300 years, 25:00', async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'relic-default-clock-6p-fixture');
    await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(100, 100));
    const chip = page.locator('[data-hud="countdown-chip"]');
    await expect(chip).toHaveAttribute('data-hud-countdown-active', 'true');
    await expect(chip.locator('[data-hud="countdown-label"]')).toHaveText('Relic');
    // 15,000 ticks to open, 100 gone.
    await expect(chip.locator('[data-hud="countdown-value"]')).toHaveText('24:50');
    await expect(chip).toHaveAttribute('data-hud-countdown-years', '298');
    await chip.hover();
    await expect(page.locator('[data-hud="tooltip"]')).toContainText('Relic victory in 298 years (24:50 of game time)');
  });
});
