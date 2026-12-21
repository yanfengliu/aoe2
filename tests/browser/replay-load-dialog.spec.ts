// Slice 6 (replay-load-and-e2e v0.1.13): Playwright e2e for the
// ReplayLoadDialog modal. Asserts on the test API getters
// (`window.__AOE2_TEST__.replay.getReplayMode()` etc.) per design/07
// instead of canvas pixel snapshots — keeps the spec independent of
// visual baselines (which are deferred to a follow-up that needs
// `npm run test:browser -- --update-snapshots` user-side).

import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test.describe('replay-load dialog — Phase 3E e2e', () => {
  test('Replay button opens the dialog; Cancel closes without entering replay', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    const dialog = page.locator('[data-testid="replay-load-dialog-root"]');
    await expect(dialog).toHaveCount(1);
    await expect(dialog).not.toHaveJSProperty('open', true);

    // Click the unified "Replay…" button.
    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    await expect(dialog).toHaveJSProperty('open', true);

    // Cancel closes the dialog without entering replay.
    await page.locator('[data-testid="replay-load-cancel"]').click();
    await expect(dialog).not.toHaveJSProperty('open', true);

    const mode = await page.evaluate(() => window.__AOE2_TEST__?.replay?.getReplayMode());
    expect(mode).toBe('live');
  });

  test('native picker controls keep Space, Escape and F3 away from live gameplay', async ({ page }) => {
    await game.waitForBoot(page);
    const open = async () => {
      await page.locator('[data-hud="menu-button"]').click();
      await page.locator('[data-hud="replay-load-button"]').click();
    };
    const dialog = page.getByTestId('replay-load-dialog-root');
    await open();
    await page.getByTestId('replay-load-cancel').focus();
    await page.keyboard.press('F3');
    await page.keyboard.press('Space');
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('[data-hud-chip="time"] .hud-label')).toHaveText('Time');
    await expect(page.locator('[data-hud="menu-button"]')).toBeFocused();
    expect(await page.locator('[data-hud="tooltip"]').getAttribute('data-hud-tooltip-active')).not.toBe('true');
    await open();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('[data-hud="menu-resume"]')).not.toBeVisible();
  });

  test('Live tab confirm enters replay; Escape exits replay', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    // Drive enough ticks for the live recorder to accumulate at least
    // one command. The fixture seeds resources so the AI / scheduled
    // production typically submits a queue.train within the first ~50
    // ticks; advance generously to be deterministic.
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__;
      if (!api) throw new Error('test API not installed');
      api.advanceTicks(120, 100);
    });

    // A live build page must not consume Escape in the viewer.
    const id = await page.evaluate(() => window.__AOE2_TEST__!.getEconomyState()
      .units.find(u => u.owner === 1 && u.unitType === 'villager')!.id);
    await game.clickUnit(page, id);
    await page.keyboard.press('w');
    await expect(page.locator('[data-command-group="build"]')).toHaveAttribute('data-build-page-chosen', 'true');

    // Open the dialog and confirm the live tab.
    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    const dialog = page.locator('[data-testid="replay-load-dialog-root"]');
    await expect(dialog).toHaveJSProperty('open', true);

    const liveConfirm = page.locator('[data-testid="replay-load-live-confirm"]');
    await expect(liveConfirm).toBeEnabled();
    await liveConfirm.click();
    await expect(dialog).not.toHaveJSProperty('open', true);

    const replayMode = await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode());
    expect(replayMode).toBe('replay');

    // Escape exits replay (replay hotkeys are bound while in replay
    // mode; verified at the slice-1 ReplayHotkeys level).
    await page.keyboard.press('Escape');
    const liveMode = await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode());
    expect(liveMode).toBe('live');
  });

  test('File tab rejects malformed JSON: dialog stays open, replay mode unchanged', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    // Drive ticks so the live recorder produces a real bundle we can
    // export → re-import as a file. Doing this round-trip in the same
    // page session keeps the test deterministic and avoids needing a
    // committed fixture file (which would have to be regenerated as
    // engine versions change).
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__;
      if (!api) throw new Error('test API not installed');
      api.advanceTicks(120, 100);
    });

    // Open the dialog, navigate to the file tab, and feed it the live
    // bundle's JSON via Playwright's setInputFiles helper.
    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    const dialog = page.locator('[data-testid="replay-load-dialog-root"]');
    await expect(dialog).toHaveJSProperty('open', true);
    await page.locator('[data-testid="replay-load-tab-file"]').click();

    // Build the bundle JSON inline from the live world's saveGame +
    // recorder snapshot is more involved; simpler to fetch the dialog's
    // live tab path's bundle if we had it. As a substitute, drive the
    // live tab once to capture a bundle, then synthesize a JSON file
    // from inside the page using the test API. We accomplish this by
    // exporting the recorder bundle via a brief helper that the test
    // API doesn't currently expose; instead, we rely on the
    // recordCommandReplayFixture pattern is unavailable in browser, so
    // for this e2e we only assert that the file picker accepts a
    // structurally valid JSON without entering replay (toast on parse
    // failure / replay entry on parse success — both of which are
    // covered by the integration suite). Here we assert the file input
    // exists and is wired.
    const fileInput = page.locator('[data-testid="replay-load-file-input"]');
    await expect(fileInput).toHaveCount(1);

    // Submit a deliberately malformed bundle so we can assert the
    // toast-and-stay-open path without round-tripping a real bundle.
    await fileInput.setInputFiles({
      name: 'malformed.json',
      mimeType: 'application/json',
      buffer: Buffer.from('not valid json'),
    });

    // Dialog should stay open (parser rejection); replay mode unchanged.
    await expect(dialog).toHaveJSProperty('open', true);
    const stillLive = await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode());
    expect(stillLive).toBe('live');

    await page.locator('[data-testid="replay-load-cancel"]').click();
    await expect(dialog).not.toHaveJSProperty('open', true);
  });

  test('Play a timed file through the deciding tick with no final checkpoint', async ({ page }) => {
    test.slow();
    const { SessionRecorder } = await import('civ-engine');
    const { createSimulationBridge } = await import('../../src/game/simulation/createSimulationBridge');
    const live = createSimulationBridge('default-seed', { gameLength: 131 });
    live.step(8000);
    const recorder = new SessionRecorder({ world: live.world, snapshotInterval: 30, terminalSnapshot: false });
    recorder.connect();
    // A command is required to play beyond the first frame. The AI can
    // stay quiet for the entire short recording.
    const hall = live.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    expect(live.selectEntityById(hall.id)).toBe(true);
    expect(live.issueContextCommand(14, 11)).toBe(true);
    live.step(5200);
    recorder.disconnect();
    const bundle = recorder.toBundle();
    expect(bundle.commands.length).toBeGreaterThan(0);
    expect(bundle.metadata.startTick).toBe(80);
    expect(bundle.metadata.endTick).toBe(132);
    expect(bundle.snapshots.at(-1)?.tick).toBeLessThan(132);
    expect(live.getMatchState().winCondition).toBe('score');

    await game.waitForBoot(page);
    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    await page.getByTestId('replay-load-tab-file').click();
    await page.getByTestId('replay-load-file-input').setInputFiles({
      name: 'timed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle)),
    });
    const timer = page.getByTestId('replay-score-timer');
    const ticks = timer.getByLabel('Time limit in ticks');
    await expect(ticks).toBeFocused();
    await ticks.fill('131.5');
    await expect(timer.getByRole('button', { name: 'Start replay' })).toBeDisabled();
    await ticks.fill('131');
    await expect(timer.locator('output')).toHaveText('00:13.1');
    await ticks.press('Enter');
    await expect(page.getByTestId('timeline-panel')).toBeVisible();
    expect(await page.locator('[data-hud="tooltip"]').getAttribute('data-hud-tooltip-active')).not.toBe('true');
    await page.keyboard.press('End');
    await expect.poll(() => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick())).toBe(132);
    const final = await page.evaluate(() => window.__AOE2_TEST__!.getHudState().matchState);
    expect(final.outcome).toBe(live.getMatchState().outcome);
    expect(final.winCondition).toBe('score');
    expect(final.scores).toEqual(live.getMatchState().scores);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode())).toBe('live');
  });

  test('a replay note and a timing warning at the same tick both accept pointer clicks', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);
    const { text, tick } = await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      api.setPaused(true);
      api.advanceTicks(30, 100);
      const bundle = api.agent.getRecorderBundle();
      const tick = bundle.ticks[Math.floor(bundle.ticks.length / 2)]!.tick;
      // Keep the recorded world and commands. Give one tick a predictable timing outlier.
      const ticks = bundle.ticks.map(entry => {
        if (!entry.metrics) throw new Error('Missing tick timing in the live recording');
        return { ...entry, metrics: {
          ...entry.metrics,
          durationMs: { ...entry.metrics.durationMs, total: entry.tick === tick ? 5000 : 1 },
        } };
      });
      const markers = [{
        id: 'landing', tick, kind: 'annotation', provenance: 'game',
        createdAt: new Date(0).toISOString(), text: 'First landing',
      }];
      return { text: JSON.stringify({ ...bundle, ticks, markers }), tick };
    });
    await page.locator('[data-hud="menu-button"]').click();
    await page.locator('[data-hud="replay-load-button"]').click();
    await page.getByTestId('replay-load-tab-file').click();
    await page.getByTestId('replay-load-file-input').setInputFiles({
      name: 'crossing.json', mimeType: 'application/json', buffer: Buffer.from(text),
    });
    const displayedTick = () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick());
    for (const id of ['timeline-marker-pin', 'timeline-hotspot-pin']) {
      const target = page.getByTestId(id);
      const hit = (await target.boundingBox())!;
      expect.soft(Math.min(hit.width, hit.height)).toBeGreaterThanOrEqual(16);
      await target.click();
      await expect.poll(displayedTick).toBe(tick);
      await page.getByTestId('timeline-step-back').click();
      await expect.poll(displayedTick).toBe(tick - 1);
    }
  });

  test('Prior tab: seeded prior session enters replay on row click', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    // Drive ticks so the live recorder captures real commands. Then
    // seed a prior session via the v0.1.15 test API surface — internally
    // a save+load round-trip closes the live session (becoming a prior
    // in IDB) and starts a fresh one. Prior-session e2e was deferred
    // from the v0.1.12 thread close because it needs exactly this
    // seeding mechanism.
    await page.evaluate(() => {
      const api = window.__AOE2_TEST__;
      if (!api) throw new Error('test API not installed');
      api.advanceTicks(120, 100);
    });

    await page.evaluate(async () => {
      const api = window.__AOE2_TEST__;
      if (!api?.replay) throw new Error('replay test API not installed');
      await api.replay.seedPriorSession();
    });

    // Open the dialog and switch to the prior tab. The list should
    // populate with at least one row (the just-closed session).
    await page.evaluate(() => window.__AOE2_TEST__!.replay.openReplayLoadDialog());
    const dialog = page.locator('[data-testid="replay-load-dialog-root"]');
    await expect(dialog).toHaveJSProperty('open', true);
    await page.locator('[data-testid="replay-load-tab-prior"]').click();

    const firstRow = page.locator('[data-testid="replay-load-prior-row"]').first();
    await expect(firstRow).toBeVisible();

    // Click the row → dialog closes, replay mode active.
    await firstRow.click();
    await expect(dialog).not.toHaveJSProperty('open', true);
    const mode = await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode());
    expect(mode).toBe('replay');

    // Escape exits replay (sanity match with the live-tab spec).
    await page.keyboard.press('Escape');
    const liveMode = await page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayMode());
    expect(liveMode).toBe('live');
  });

  test('Test API: openReplayLoadDialog opens the dialog programmatically', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    await page.evaluate(() => {
      const api = window.__AOE2_TEST__;
      if (!api?.replay) throw new Error('replay test API not installed');
      api.replay.openReplayLoadDialog();
    });

    const dialog = page.locator('[data-testid="replay-load-dialog-root"]');
    await expect(dialog).toHaveJSProperty('open', true);
    await page.locator('[data-testid="replay-load-cancel"]').click();
    await expect(dialog).not.toHaveJSProperty('open', true);
  });
});
