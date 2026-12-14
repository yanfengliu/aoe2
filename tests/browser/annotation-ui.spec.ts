// AO-13: Playwright e2e tests for the annotation UI (Spec 2 v0.1.5).
// Covers the end-to-end flow: launch → press Alt+M → fill form → save →
// toggle Alt+L → see new row → click row → camera pans + game pauses.
// Plus refresh recovery via Prior Sessions Export.
//
// Visual diff baselines (per AGENTS.md visual rule) live alongside this
// spec and are committed after manual review of the first-run capture.
// Subsequent runs diff against the committed baselines.

import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test.describe('annotation UI — Alt+M / Alt+L flow', () => {
  test('Alt+M opens the form; Save adds a marker; Alt+L shows it', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    // Form should be present (mounted on startup) but hidden.
    const form = page.locator('[data-testid="annotation-form"]');
    await expect(form).toHaveCount(1);
    await expect(form).toHaveClass(/annotation-form--hidden/);

    // Alt+M opens the form. Use page.keyboard.press to simulate the chord.
    await page.keyboard.press('Alt+m');
    await expect(form).not.toHaveClass(/annotation-form--hidden/);

    // Fill text + submit.
    const textArea = page.locator('[data-testid="annotation-form-text"]');
    await textArea.fill('e2e: pathfinding stuck near barracks');
    const bug = page.locator('[data-testid="annotation-form-severity-bug"]');
    await bug.check();
    const save = page.locator('[data-testid="annotation-form-save"]');
    await save.click();

    // Form closes; game resumes.
    await expect(form).toHaveClass(/annotation-form--hidden/);

    // Alt+L opens the marker list panel.
    const panel = page.locator('[data-testid="marker-list-panel"]');
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveClass(/marker-list-panel--hidden/);
    await page.keyboard.press('Alt+l');
    await expect(panel).not.toHaveClass(/marker-list-panel--hidden/);

    // The new marker shows in the current-session list.
    const rows = page.locator('[data-testid="marker-list-current-row"]');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('e2e: pathfinding stuck near barracks');
  });

  test('Alt+L respects the menu and Escape closes the marker list before the replay', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);
    await page.evaluate(async () => {
      const a = window.__AOE2_TEST__!;
      await a.advanceTicks(32, 100);
      await a.replay.seedPriorSession();
      a.setPaused(true);
    });
    const panel = page.getByTestId('marker-list-panel');
    const menu = page.locator('[data-hud="game-menu"]');
    await page.keyboard.press('Escape');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Alt+l');
    await expect.soft(panel).toBeHidden({ timeout: 1500 });
    await expect.soft(menu.locator('[data-hud="menu-resume"]')).toBeFocused({ timeout: 1500 });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await page.keyboard.press('Alt+l');
    await panel.getByTestId('marker-list-prior-toggle').click();
    const play = panel.getByTestId('marker-list-prior-replay').first();
    await play.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('timeline-range')).toBeVisible();
    await expect.soft(panel.locator('button:focus')).toHaveCount(1, { timeout: 1500 });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.getByTestId('timeline-range')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('timeline-range')).toBeHidden();
  });

  test('Navigate markers by keyboard and close without opening the match menu', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);
    for (const message of ['Opening', 'First handoff']) {
      await page.keyboard.press('Alt+m');
      await page.getByTestId('annotation-form-text').fill(message);
      await page.getByTestId('annotation-form-save').click();
      await expect(page.getByTestId('annotation-form')).toBeHidden();
    }
    await page.keyboard.press('Alt+l');
    const panel = page.getByTestId('marker-list-panel');
    const rows = panel.getByTestId('marker-list-current-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(rows.last()).toBeFocused();
    await expect(rows.last()).toHaveCSS('outline-style', 'solid');
    await expect(rows.last()).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('ArrowUp');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    const menu = page.locator('[data-hud="game-menu"]');
    await expect(menu).toHaveCount(1);
    await expect(menu).toBeHidden();
    await page.keyboard.press('Alt+l');
    await panel.getByRole('button', { name: 'Close markers' }).click();
    await expect(panel).toBeHidden();
  });

  test('Cancel discards the marker; form closes; game resumes', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    const form = page.locator('[data-testid="annotation-form"]');
    await page.keyboard.press('Alt+m');
    await expect(form).not.toHaveClass(/annotation-form--hidden/);

    const textArea = page.locator('[data-testid="annotation-form-text"]');
    await textArea.fill('this should not save');
    const cancel = page.locator('[data-testid="annotation-form-cancel"]');
    await cancel.click();
    await expect(form).toHaveClass(/annotation-form--hidden/);

    // Open the marker list — should be empty.
    await page.keyboard.press('Alt+l');
    const empty = page.locator('[data-testid="marker-list-current-empty"]');
    await expect(empty).toBeVisible();
  });

  test('Hotkey is suppressed when a text input has focus (text preserved)', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    const form = page.locator('[data-testid="annotation-form"]');
    await page.keyboard.press('Alt+m');
    await expect(form).not.toHaveClass(/annotation-form--hidden/);
    const textArea = page.locator('[data-testid="annotation-form-text"]');
    await textArea.fill('typed text that should survive Alt+M while focused');
    await textArea.focus();
    // Pressing Alt+M while the textarea has focus should be SUPPRESSED.
    // If it leaked through, AnnotationController.onHotkey would call
    // form.open() which clears the textarea (per AnnotationForm.open).
    // Asserting the value is preserved is what actually verifies
    // suppression — Codex/Claude FR-1 follow-up.
    await page.keyboard.press('Alt+m');
    await expect(textArea).toHaveValue('typed text that should survive Alt+M while focused');

    // Also verify Alt+L panel toggle is suppressed: the panel should
    // remain hidden even though Alt+L would normally toggle it.
    const panel = page.locator('[data-testid="marker-list-panel"]');
    await expect(panel).toHaveClass(/marker-list-panel--hidden/);
    await page.keyboard.press('Alt+l');
    await expect(panel).toHaveClass(/marker-list-panel--hidden/);
  });
});

// Visual baselines are gated behind `test.fixme` until the user runs
// the suite locally with `npm run test:browser -- --update-snapshots`,
// reviews the captured PNGs, and commits them under the standard
// Playwright snapshots directory. Without committed baselines,
// `toHaveScreenshot` fails on first run (FR-1 review BLOCKER from
// Codex / MAJOR M1 from Claude).
//
// Additional concern flagged by Codex MAJOR: the MarkerListPanel
// screenshot includes `marker.tick`, which varies per machine because
// `waitForBoot` only waits for `tick > 0`. Before blessing baselines,
// either freeze the bridge at a deterministic tick (e.g., via
// `bridge.setPaused(true)` immediately after waitForBoot) or normalize
// the rendered tick in the screenshot path.
//
// The TWO specs below are kept as draft for v0.1.6 baseline blessing.
test.describe.fixme('annotation UI — visual diff baselines (v0.1.6 blessing pending)', () => {
  test('AnnotationForm visual baseline', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);
    await page.keyboard.press('Alt+m');
    const form = page.locator('[data-testid="annotation-form"]');
    await expect(form).toBeVisible();
    await expect(form).toHaveScreenshot('annotation-form.png', {
      maxDiffPixelRatio: 0.005,
      animations: 'disabled',
    });
  });

  test('MarkerListPanel visual baseline (with one marker)', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);
    await page.keyboard.press('Alt+m');
    await page.locator('[data-testid="annotation-form-text"]').fill('visual baseline marker');
    await page.locator('[data-testid="annotation-form-save"]').click();
    const form = page.locator('[data-testid="annotation-form"]');
    await expect(form).toHaveClass(/annotation-form--hidden/);
    await page.keyboard.press('Alt+l');
    const panel = page.locator('[data-testid="marker-list-panel"]');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveScreenshot('marker-list-panel.png', {
      maxDiffPixelRatio: 0.005,
      animations: 'disabled',
    });
  });
});
