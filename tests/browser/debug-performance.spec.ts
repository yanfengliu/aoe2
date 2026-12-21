// Real controls on the opening map and one local replay. This checks the
// counters, legibility and test hooks, with no minimum frame rate.
import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function showPerformance(page: Page) {
  for (let i = 0; i < 5; i++) await page.keyboard.press('F2');
  const overlay = page.locator('[data-hud="debug-overlay"]');
  await expect(overlay).toHaveAttribute('data-hud-debug-mode', 'perf');
  await expect(overlay).toContainText(/FPS [\d.]+\s+p95 [\d.]+ ms\s+\(\d+ frames\)/);
  return overlay;
}

test('F2 shows real frame and order counters clear of the HUD at 800x600', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await game.waitForBoot(page);
  await page.keyboard.press('F3');
  await page.keyboard.press('h');
  await page.locator('[data-command="train-villager"]').click();
  const overlay = await showPerformance(page);
  const sample = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const debug = api.getDebugSnapshot();
    const previous = api.getWorldRendererState().framesDrawn;
    const attempted = window.advanceTime!(300);
    // Even a refused time step does its requested draw. Compare counters
    // from the same frame, since a second draw can reuse a shadow map.
    const { metrics, models, framesDrawn } = api.getWorldRendererState();
    return {
      calls: metrics.drawCalls, triangles: metrics.triangles, actors: models.actors, scenery: models.scenery,
      player: debug.pendingHumanCommands, system: debug.pendingSystemCommands, tick: debug.tick,
      attempted, draws: framesDrawn - previous, text: JSON.parse(window.render_game_to_text!()),
    };
  });
  expect(sample.attempted).toMatchObject({ refusedBecause: 'paused', ticksAdvanced: 0 });
  expect(sample.draws).toBe(1);
  expect(sample.player).toBe(1);
  for (const n of [sample.calls, sample.triangles, sample.actors, sample.scenery]) expect(n).toBeGreaterThan(0);
  expect(sample.text).toMatchObject({
    mode: 'live', tick: sample.tick, paused: true,
    selected: { type: 'town-center', owner: 1 },
    visuals: { drawCalls: sample.calls, triangles: sample.triangles, actors: sample.actors, scenery: sample.scenery },
  });
  for (const label of [
    'Live', `Tick ${sample.tick}`, `Player ${sample.player}`, `System ${sample.system}`,
    `Draw calls ${sample.calls}`, `Triangles ${sample.triangles}`,
    `Actors ${sample.actors}`, `Scenery ${sample.scenery}`,
  ]) await expect(overlay).toContainText(label);

  const fits = await overlay.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const blocked = ['.hud-bar', '.hud-panel--selection', '.hud-panel--map'].filter((selector) => {
      const other = document.querySelector(selector)!.getBoundingClientRect();
      return other.left < rect.right && other.right > rect.left && other.top < rect.bottom && other.bottom > rect.top;
    });
    return {
      blocked, inView: rect.top >= 0 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
      clipped: node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight,
      readable: parseFloat(getComputedStyle(node).fontSize) >= 12,
      clickThrough: getComputedStyle(node).pointerEvents === 'none',
    };
  });
  expect(fits).toEqual({ blocked: [], inView: true, clipped: false, readable: true, clickThrough: true });
  await page.keyboard.press('F3');
  await expect(overlay).toContainText('Player 0');
  await expect(page.locator('[data-queue-status-label]')).toHaveText('Creating Villager');
});

test('an explicit time step redraws once and leaves the test pause in place', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await page.locator('[data-command="train-villager"]').click();
  const step = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const tick = api.getHudState().tick;
    const frames = api.getWorldRendererState().framesDrawn;
    const report = window.advanceTime!(500);
    const text = JSON.parse(window.render_game_to_text!());
    return { tick, report, text, draws: api.getWorldRendererState().framesDrawn - frames };
  });
  expect(step.report).toMatchObject({ ticksAdvanced: 5, refusedBecause: null });
  expect(step.draws).toBe(1);
  expect(step.text).toMatchObject({ paused: true, tick: step.tick + 5, selected: { type: 'town-center' } });
  expect(step.text.selected.queue).toHaveLength(1);
  await game.waitForRenderedFrames(page, 3);
  expect((await game.getHudState(page)).tick).toBe(step.tick + 5);
  await expect(page.locator('[data-queue-status-label]')).toHaveText('Creating Villager');
});

test('test pause survives the menu and F3 until explicitly released', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await page.locator('[data-command="train-villager"]').click();
  const before = (await game.getHudState(page)).tick;
  expect((await page.evaluate(() => window.advanceTime!(1000))).ticksAdvanced).toBe(10);
  let expected = before + 10;
  async function checkPause() {
    await game.waitForRenderedFrames(page, 3, 250);
    const held = await page.evaluate(() => ({
      text: JSON.parse(window.render_game_to_text!()),
      tick: window.__AOE2_TEST__!.getHudState().tick,
    }));
    expect(held.tick).toBe(expected);
    expect(held.text).toMatchObject({ tick: expected, mode: 'live', paused: true });
    expect((await page.evaluate(() => window.advanceTime!(100))).ticksAdvanced).toBe(1);
    expected += 1;
  }

  await page.locator('[data-hud="menu-button"]').click();
  expect((await page.evaluate(() => window.advanceTime!(100))).refusedBecause).toBe('paused');
  await page.locator('[data-hud="menu-resume"]').click();
  await checkPause();
  await page.keyboard.press('F3');
  expect((await page.evaluate(() => window.advanceTime!(100))).refusedBecause).toBe('paused');
  await page.keyboard.press('F3');
  await checkPause();

  await page.evaluate(() => window.__AOE2_TEST__!.setPaused(false));
  await expect.poll(async () => (await game.getHudState(page)).tick).toBeGreaterThan(expected);
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text!()).paused)).toBe(false);
});

test('test pause survives replay exit until explicitly released', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await page.locator('[data-command="train-villager"]').click();
  const before = (await game.getHudState(page)).tick;
  expect((await page.evaluate(() => window.advanceTime!(1000))).ticksAdvanced).toBe(10);
  let expected = before + 10;

  await page.locator('[data-hud="menu-button"]').click();
  await page.locator('[data-hud="replay-load-button"]').click();
  await page.getByTestId('replay-load-live-confirm').click();
  await expect(page.getByTestId('timeline-fog-owner')).toBeVisible();
  await page.keyboard.press('F3');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('timeline-fog-owner')).toBeHidden();
  await game.waitForRenderedFrames(page, 3, 250);
  const held = await page.evaluate(() => ({
    text: JSON.parse(window.render_game_to_text!()),
    tick: window.__AOE2_TEST__!.getHudState().tick,
  }));
  expect(held.tick).toBe(expected);
  expect(held.text).toMatchObject({ tick: expected, mode: 'live', paused: true });
  expect((await page.evaluate(() => window.advanceTime!(100))).ticksAdvanced).toBe(1);
  expected += 1;
  await game.waitForRenderedFrames(page, 3, 250);
  expect((await game.getHudState(page)).tick).toBe(expected);

  await page.evaluate(() => window.__AOE2_TEST__!.setPaused(false));
  await expect.poll(async () => (await game.getHudState(page)).tick).toBeGreaterThan(expected);
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text!()).paused)).toBe(false);
});

test('read-only client hooks leave gameplay and the test API usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'advanceTime', { value: () => 'client time', writable: false });
    Object.defineProperty(window, 'render_game_to_text', { get: () => () => 'client text' });
  });
  await game.waitForBoot(page);
  const hooks = await page.evaluate(() => [window.advanceTime!(100), window.render_game_to_text!()]);
  expect(hooks).toEqual(['client time', 'client text']);
  const before = (await game.getHudState(page)).tick;
  await expect.poll(async () => (await game.getHudState(page)).tick).toBeGreaterThan(before);
});

test('F2 and game text follow replay mode and fog perspective, and replay owns its clock', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.evaluate(() => {
    window.__AOE2_TEST__!.stepTicks(10);
    window.__AOE2_TEST__!.setPaused(false);
  });
  const overlay = await showPerformance(page);
  await page.keyboard.press('Escape');
  await page.locator('[data-hud="replay-load-button"]').click();
  await page.getByTestId('replay-load-live-confirm').click();
  await expect(overlay).toContainText(/Replay paused.*P1/);
  await page.getByTestId('timeline-fog-owner').click();
  await expect(overlay).toContainText(/Replay paused.*P2/);
  const replay = await page.evaluate(() => ({
    tick: window.__AOE2_TEST__!.replay.getReplayCurrentTick(),
    report: window.advanceTime!(500),
    text: JSON.parse(window.render_game_to_text!()),
  }));
  expect(replay.report).toMatchObject({ ticksAdvanced: 0, refusedBecause: 'replay' });
  expect(replay.text).toMatchObject({ mode: 'replay', paused: true, tick: replay.tick, fogOwner: 2 });
  await page.locator('[data-hud="menu-button"]').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('timeline-fog-owner')).toBeVisible();
  await page.keyboard.press('F3');
  await page.keyboard.press('Escape');
  await expect(overlay).toContainText('Live');
  const live = await page.evaluate(() => JSON.parse(window.render_game_to_text!()));
  expect(live).toMatchObject({ mode: 'live', paused: false });
  await expect.poll(async () => (await game.getHudState(page)).tick).toBeGreaterThan(live.tick);
});

test('the traffic grid and precise position follow live selection and F2 at 800x600', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const unit = await page.evaluate(() => window.__AOE2_TEST__!.getEconomyState().units.find(
    u => u.owner === 1 && u.unitType === 'villager',
  )!);
  await page.keyboard.press('F2');
  await page.keyboard.press('F2');
  const overlay = page.locator('[data-hud="debug-overlay"]');
  await expect(overlay).toContainText('Select one of your visible units');
  await game.clickUnit(page, unit.id);
  const tiles = overlay.locator('[data-cell]');
  await expect(overlay).toContainText(`Villager #${unit.id}`);
  await expect(tiles).toHaveCount(9);
  await expect(tiles.nth(4)).toHaveAttribute('data-cell', 'here');
  await expect(overlay.locator('[data-cell="units"]').first()).toBeVisible();
  const bounds = await overlay.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThan(300);
  expect(bounds!.y + bounds!.height).toBeLessThan(300);
  await page.keyboard.press('h');
  await expect(tiles).toHaveCount(0);
  await game.clickUnit(page, unit.id);
  for (let i = 0; i < 4; i++) await page.keyboard.press('F2');
  await expect(overlay).toContainText('coarse-vs-fine');
  await expect(overlay).toContainText(/Offset\s+-?\d+\.\d\d, -?\d+\.\d\d/);
  await expect(tiles).toHaveCount(0);
  await page.keyboard.press('F2');
  await expect(overlay).toBeHidden();
});

// The inspector and the portrait sheet have different failure modes. Keep the
// real replay, camera clicks and owner switches in both, with independent
// timing on software renderers (run 49994306746, 21.0s of 30s combined).
async function openVillageReplay(page: Page, inspecting: boolean) {
  await page.setViewportSize({ width: 800, height: 600 });
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const sheets = new Set<string>();
  page.on('response', response => {
    const team = response.url().match(/\/scenes\/team-(\d+)\.webp$/);
    if (team && response.ok()) sheets.add(team[1]!);
  });
  const unit = await page.evaluate(() => window.__AOE2_TEST__!.getEconomyState().units.find(
    u => u.owner === 1 && u.unitType === 'villager',
  )!);
  if (inspecting) {
    await page.keyboard.press('F2');
    await page.keyboard.press('F2');
  }
  const overlay = page.locator('[data-hud="debug-overlay"]');
  const tiles = overlay.locator('[data-cell]');
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(10); });
  await page.keyboard.press('Escape');
  // Keyboard activation avoids waiting for layout stability on every button
  // while the software renderer paints the replay. Keep the real map clicks.
  const replay = page.locator('[data-hud="replay-load-button"]');
  const start = page.getByTestId('replay-load-live-confirm');
  await expect(replay).toBeVisible();
  await replay.press('Enter');
  await expect(start).toBeVisible();
  await start.press('Enter');
  const fog = page.getByTestId('timeline-fog-owner');
  await expect(fog).toBeVisible();
  const other = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const drawn = new Set(api.getRenderState().entities.filter(e => e.kind === 'unit').map(e => e.id));
    return api.getEconomyState().units.find(u => u.owner === 2 && u.unitType === 'villager' && !drawn.has(u.id))!;
  });
  expect(other).toBeDefined();
  // The camera hook synchronously refreshes the view before clickUnit reads it.
  const centerOn = (cell: { x: number; y: number }) =>
    page.evaluate(({ x, y }) => window.__AOE2_TEST__!.centerCameraOnWorldPosition(x, y), cell);
  return { unit, other, overlay, tiles, fog, sheets, centerOn };
}

async function seekVillageEnd(page: Page) {
  const end = await page.getByTestId('timeline-range').getAttribute('max');
  expect(Number(end)).toBeGreaterThan(0);
  await page.getByTestId('timeline-range').press('End');
  return end;
}

test('the traffic grid follows replay sight and seeking at 800x600', async ({ page }) => {
  const { unit, other, overlay, tiles, fog, sheets, centerOn } = await openVillageReplay(page, true);
  await game.clickUnit(page, unit.id);
  await expect(tiles).toHaveCount(9);
  await fog.press('Enter');
  await Promise.all([
    expect(tiles).toHaveCount(0),
    expect(overlay).not.toContainText(`Villager #${unit.id}`),
  ]);
  await centerOn(other);
  expect([...sheets]).toEqual([]);
  await game.clickUnit(page, other.id);
  await Promise.all([
    expect(overlay).toContainText(`Villager #${other.id}`),
    expect.poll(() => [...sheets]).toEqual(['2']),
    expect(tiles).toHaveCount(9),
  ]);
  const end = await seekVillageEnd(page);
  await expect(overlay).toContainText(`Villager #${other.id}   Tick ${end}`);
  await fog.press('Enter');
  await Promise.all([
    expect(tiles).toHaveCount(0),
    expect(overlay).not.toContainText(`Villager #${other.id}`),
    expect.poll(async () => (await game.getSelectionState(page)).selectedCount).toBe(0),
  ]);
});

test('team portraits follow replay sight and seeking at 800x600', async ({ page }) => {
  const { unit, other, fog, sheets, centerOn } = await openVillageReplay(page, false);
  await fog.press('Enter');
  await centerOn(other);
  expect([...sheets]).toEqual([]);
  await game.clickUnit(page, other.id);
  const portrait = page.locator('[data-selection-unit-icons] [data-portrait="villager"]');
  await Promise.all([
    expect(portrait).toHaveCSS('background-image', /team-2\.webp.*portraits\.webp/),
    expect.poll(() => [...sheets]).toEqual(['2']),
  ]);
  const end = await seekVillageEnd(page);
  await expect.poll(() => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick())).toBe(Number(end));
  await fog.press('Enter');
  await expect.poll(async () => (await game.getSelectionState(page)).selectedCount).toBe(0);
  await centerOn(unit);
  await game.clickUnit(page, unit.id);
  await expect(portrait).toHaveCSS('background-image', /portraits\.webp/);
  await expect(portrait).not.toHaveCSS('background-image', /team-2\.webp/);
});

for (const lead of ['sheep', 'worker']) {
  test(`the first eligible inspector unit in a mixed group led by a ${lead}`, async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    const [sheep, worker] = await page.evaluate(() => {
      const { resources, units } = window.__AOE2_TEST__!.getEconomyState();
      return [
        resources.find(r => r.resourceType === 'sheep' && (r.owner === 1 || r.baseOwner === 1))!.id,
        units.find(u => u.owner === 1 && u.unitType === 'villager')!.id,
      ] as const;
    });
    const overlay = page.locator('[data-hud="debug-overlay"]');
    await page.keyboard.press('F2');
    await page.keyboard.press('F2');
    const first = lead === 'sheep' ? sheep : worker;
    const second = lead === 'sheep' ? worker : sheep;
    await game.clickUnit(page, first);
    if (first === sheep) await expect(overlay).toContainText('Select one of your visible units');
    await page.keyboard.down('Shift');
    try {
      await game.clickUnit(page, second);
    } finally {
      await page.keyboard.up('Shift');
    }
    await expect.poll(async () => (await game.getSelectionState(page)).selectedEntityIds).toEqual([first, second]);
    await expect(overlay).toContainText(`Villager #${worker}`);
  });
}

test('holding still while paused saves draws and leaves controls, stepping and resize live', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const settle = () => page.evaluate(async () => {
    const api = window.__AOE2_TEST__!;
    const frames = (n: number) => new Promise<void>(resolve => {
      const again = () => { if (--n === 0) resolve(); else requestAnimationFrame(again); };
      requestAnimationFrame(again);
    });
    await frames(4);
    const before = api.getWorldRendererState();
    await frames(10);
    const after = api.getWorldRendererState();
    return {
      tick: api.getHudState().tick, draws: after.framesDrawn,
      idle: after.framesDrawn - before.framesDrawn, commits: after.metrics.frames - before.metrics.frames,
    };
  });
  let previous = await settle();
  expect(previous).toMatchObject({ idle: 0, commits: 0 });
  const changed = async (ticks = 0) => {
    const now = await settle();
    expect(now.draws).toBeGreaterThan(previous.draws);
    expect(now).toMatchObject({ tick: previous.tick + ticks, idle: 0, commits: 0 });
    previous = now;
  };
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  await changed();
  await page.evaluate(() => window.__AOE2_TEST__!.stepTicks(2));
  await changed(2);
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(13, 10));
  await changed();
  await page.setViewportSize({ width: 912, height: 700 });
  await changed();
});
