// Exercise the visible thumb, keyboard controls and simulated input separately.
// The controller previews a drag before the replay world commits on release.

import { expect, test, type Locator } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

// Dispatches a value-then-event sequence on a native <input type=range>
// that mirrors what the user produces by dragging + releasing the
// thumb: an `input` event for the coalesced-scrub callback, then a
// `change` event for the commit callback. (TimelinePanel also listens
// to `pointerup` for commit; either one works here.)
async function commitRangeValue(range: Locator, value: number): Promise<void> {
  await range.evaluate((el, v) => {
    const input = el as HTMLInputElement;
    input.value = String(v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

test.describe('replay-scrub timeline — Phase 3C+ e2e', () => {
  test.beforeEach(async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    // Drive ticks so the live recorder accumulates commands.
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__;
      if (!api) throw new Error('test API not installed');
      api.advanceTicks(120, 100);
    });

    // Use the seeded prior-session path — a live-session bundle has
    // `metadata.endTick === 0` until the session is stopped, so the
    // timeline scrubber would be disabled (slider min === max). The
    // save+load round-trip in seedPriorSession() closes the session
    // and persists finalized metadata, so the prior tab's bundle has
    // a real endTick that the scrubber can drive.
    await page.evaluate(async () => {
      await window.__AOE2_TEST__!.replay.seedPriorSession();
    });

    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    await page.locator('[data-testid="replay-load-tab-prior"]').click();
    await page.locator('[data-testid="replay-load-prior-row"]').first().click();
    // Row click → async loadPriorSessionBundle from IDB → enterReplay.
    // Wait for the mode flip rather than reading immediately (race).
    await expect.poll(
      () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode()),
      { timeout: 5000 },
    ).toBe('replay');
  });

  test('the replay strip stays on one row and a real drag commits the visible world', async ({ page }) => {
    const bar = page.getByTestId('timeline-panel');
    const seek = page.getByRole('slider', { name: 'Replay timeline' });
    const max = Number(await seek.getAttribute('max'));
    expect(max).toBeGreaterThan(100);
    for (const [width, height] of [[640, 560], [760, 600], [761, 600], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      const layout = await bar.evaluate(panel => {
        const bounds = panel.getBoundingClientRect();
        const map = document.querySelector('.hud-panel--map')!.getBoundingClientRect();
        const controls = Array.from(panel.querySelectorAll(
          'button:not([data-testid$="-pin"]), input, [data-testid="timeline-clock"]',
        ), el => el.getBoundingClientRect());
        return {
          height: bounds.height, clearance: bounds.top - map.bottom,
          narrowest: Math.min(...controls.map(box => box.width)),
          contained: controls.every(box => box.left >= bounds.left && box.right <= bounds.right
            && box.top >= bounds.top && box.bottom <= bounds.bottom),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect.soft(layout.height, String(width)).toBeLessThanOrEqual(60);
      expect.soft(layout.clearance).toBeGreaterThanOrEqual(6);
      expect.soft(layout.narrowest).toBeGreaterThanOrEqual(30);
      expect.soft(layout.contained).toBe(true);
      expect.soft(layout.overflow).toBeLessThanOrEqual(0);
      const rail = (await seek.boundingBox())!;
      expect(rail.width).toBeGreaterThan(width * 0.28);
      await seek.press('Home');
      const y = rail.y + rail.height / 2;
      await page.mouse.move(rail.x + 6, y);
      await page.mouse.down();
      await page.mouse.move(rail.x + rail.width / 2, y, { steps: 6 });
      await page.mouse.up();
      const tick = Number(await seek.inputValue());
      expect(Math.abs(tick - max / 2)).toBeLessThanOrEqual(2);
      await expect.poll(() => page.evaluate(() => window.__AOE2_TEST__!.getRenderState().tick)).toBe(tick);
      await expect(seek).toHaveAttribute('aria-valuetext', new RegExp('tick ' + tick + ' of ' + max));
    }
    await expect(page.getByRole('group', { name: 'Replay controls' })).toBeVisible();
    await expect(page.getByTestId('timeline-play-toggle')).toHaveAttribute('aria-keyshortcuts', 'Space');
    await expect(page.getByTestId('timeline-exit')).toHaveAttribute('aria-keyshortcuts', 'Escape');
  });

  test('Timeline range scrub commits to the requested tick', async ({ page }) => {
    const timeline = page.locator('[data-testid="timeline-panel"]');
    await expect(timeline).toBeVisible();

    const range = page.locator('[data-testid="timeline-range"]');
    await expect(range).toBeVisible();

    // Read the range's max so we pick a deterministic mid-replay
    // target rather than a hard-coded tick that might be out-of-range.
    const maxValueRaw = await range.getAttribute('max');
    const maxValue = Number(maxValueRaw ?? '0');
    expect(maxValue).toBeGreaterThan(0);
    // Aim a third of the way in — well within the bundle's range and
    // far enough from start/end to verify both bounds work.
    const targetTick = Math.max(1, Math.floor(maxValue / 3));

    await commitRangeValue(range, targetTick);

    // The controller's coalesced-scrub path is synchronous (chain:
    // input listener → controller.scrubTo({ coalesce: true }) →
    // displayedTick = targetTick). `expect.poll` keeps the assertion
    // robust if a future refactor inserts a microtask anywhere in
    // that chain.
    await expect.poll(
      () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick()),
      { timeout: 2000 },
    ).toBe(targetTick);
  });

  test('Step-back and step-forward buttons advance the replay one tick at a time', async ({ page }) => {
    const range = page.locator('[data-testid="timeline-range"]');
    const maxValueRaw = await range.getAttribute('max');
    const maxValue = Number(maxValueRaw ?? '0');
    expect(maxValue).toBeGreaterThan(2);

    // Seed a known mid-replay tick first so step-back has somewhere
    // to step back FROM (start tick is the lower bound).
    const seedTick = Math.max(2, Math.floor(maxValue / 2));
    await commitRangeValue(range, seedTick);
    await expect.poll(
      () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick()),
      { timeout: 2000 },
    ).toBe(seedTick);

    await page.locator('[data-testid="timeline-step-forward"]').click();
    await expect.poll(
      () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick()),
      { timeout: 2000 },
    ).toBe(seedTick + 1);

    // Step back twice (returns below the seed).
    await page.locator('[data-testid="timeline-step-back"]').click();
    await page.locator('[data-testid="timeline-step-back"]').click();
    await expect.poll(
      () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick()),
      { timeout: 2000 },
    ).toBe(seedTick - 1);
  });

  test('Space toggles the visible replay controls and the clock returns to live shortcuts on exit', async ({ page }) => {
    const chip = page.locator('[data-hud-chip="time"]');
    const play = page.getByTestId('timeline-play-toggle');
    const clock = page.getByTestId('timeline-clock');
    const title = await page.getByTestId('timeline-source').getAttribute('title');
    expect(title).toBeTruthy();
    await expect(clock).toHaveAttribute('title', title!);
    await expect(chip).toHaveAttribute('data-tooltip', /Space/);
    await expect(chip).not.toHaveAttribute('data-tooltip', /F3/);
    await page.locator('.voxel-world-canvas').focus();
    await page.keyboard.press('Space');
    await expect(play).toHaveAccessibleName('Pause replay playback');
    await page.keyboard.press('Space');
    await expect(play).toHaveAccessibleName('Play replay playback');
    await page.getByTestId('timeline-exit').click();
    await expect(chip).toHaveAttribute('data-tooltip', /F3/);
  });

  test('Exit button leaves replay mode', async ({ page }) => {
    await page.locator('[data-testid="timeline-exit"]').click();
    const mode = await page.evaluate(() =>
      window.__AOE2_TEST__!.replay.getReplayMode(),
    );
    expect(mode).toBe('live');
  });
});
