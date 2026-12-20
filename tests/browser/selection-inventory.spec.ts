import { expect, test } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

// A farm or trap is a building with a resource. Its quantity used to land
// opposite the civilization and wrap to three lines in the desktop card.
test('remaining food has its own readable line and hover help', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await game.waitForBootWithSeed(page, 'fish-trap-blocks-fixture');
  expect(await game.selectOwnedBuildingDirect(page, 1, 'fish-trap')).toBe(true);
  await game.expectSelectionDetail(page, 'inventory', '715 / 715 food remaining');

  const row = page.locator('[data-selection-detail="inventory"]');
  for (const [width, height] of [[1280, 800], [1121, 700], [800, 600], [640, 560]]) {
    await page.setViewportSize({ width, height });
    const geometry = await row.evaluate((element) => {
      const value = element.querySelector('[data-selection-detail-value]')!;
      const card = element.closest('.hud-selection-summary')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(value);
      const rect = range.getBoundingClientRect();
      return {
        lines: new Set(Array.from(range.getClientRects(), (r) => r.top)).size,
        inside: rect.right <= card.right && rect.bottom <= card.bottom,
      };
    });
    expect(geometry, `food at ${width}px`).toEqual({ lines: 1, inside: true });
  }
  await row.hover();
  await expect(page.locator('[data-hud="tooltip"]')).toContainText('remaining');
});

// A compact stock readout should give unused space back to the map. The
// selection band and floating hotkeys must stay put when the stock changes.
for (const [label, sizes, verifyPointer] of [
  ['desktop widths', [[1280, 800], [1121, 700]] as const, false],
  ['compact widths', [[1120, 700], [800, 600]] as const, false],
  ['narrowest width', [[640, 560]] as const, true],
] as const) {
  test(`a resource card fits one portrait and leaves the ground above clickable (${label})`, async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const type of ['gold-mine', 'tree', 'stone-mine', 'berry-bush']) {
        const ok = await page.evaluate((kind) => {
          const api = window.__AOE2_TEST__!;
          const resource = api.getEconomyState().resources.find(r => r.resourceType === kind
            && (r.owner === 1 || r.baseOwner === 1));
          return resource && api.selectEntityAtCell(resource.x, resource.y);
        }, type);
        expect(ok).toBe(true);
        const card = page.locator('.hud-selection-summary');
        await expect(card.locator('[data-selection-entity-icon]')).toHaveAttribute('data-selection-entity-icon', type);
        const result = await card.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const portrait = element.querySelector('.hud-selection-unit-chip')!.getBoundingClientRect();
          const inventory = element.querySelector('[data-selection-detail-value="inventory"]')!;
          const amount = inventory.getBoundingClientRect();
          const stock = element.querySelector('[data-selection-supply]');
          const bar = stock && getComputedStyle(stock, '::after');
          return {
            compact: bounds.height <= 92 && bounds.width <= 328,
            beside: amount.left > portrait.right && amount.right <= bounds.right && amount.bottom <= bounds.bottom,
            labelFits: inventory.scrollWidth <= inventory.clientWidth + 1 && amount.height <= 20,
            exposed: document.elementFromPoint(bounds.left + 120, bounds.top - 14)?.matches('.voxel-world-canvas'),
            stock: stock ? (stock as HTMLElement).style.getPropertyValue('--supply-left').trim() : null,
            drawn: bar && parseFloat(bar.height) >= 3 && bar.backgroundImage !== 'none',
          };
        });
        expect(result, `${type} at ${width}`).toEqual({
          compact: true, beside: true, labelFits: true, exposed: true, stock: '100%', drawn: true,
        });
      }
    }
    if (!verifyPointer) return;
    const row = page.locator('[data-selection-detail="inventory"]');
    await row.hover();
    await expect(page.locator('[data-hud="tooltip"]')).toContainText('remaining');
    await page.mouse.move(0, 0);
    const bounds = (await page.locator('.hud-selection-summary').boundingBox())!;
    await page.evaluate(() => {
      document.querySelector('.voxel-world-canvas')!.addEventListener('pointerdown', event => {
        if (event.isTrusted) document.body.setAttribute('data-ground-received-pointer', 'true');
      }, { once: true });
    });
    await page.mouse.click(bounds.x + 120, bounds.y - 14);
    await expect(page.locator('body')).toHaveAttribute('data-ground-received-pointer', 'true');
  });
}

test('the same selected bush loses supply as villagers bring food home', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const ordered = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const { width, height } = api.getMapSize();
    const bush = api.getEconomyState().resources.find(r => r.resourceType === 'berry-bush' && r.baseOwner === 1)!;
    return api.selectOwnedUnitsByTypeInRect('villager', 0, 0, width - 1, height - 1)
      && api.issueContextCommand(bush.x, bush.y)
      && api.selectEntityAtCell(bush.x, bush.y);
  });
  expect(ordered).toBe(true);
  const supply = page.locator('[data-selection-supply="food"]');
  await expect(supply).toHaveCount(1);
  const full = await supply.boundingBox();
  const selected = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const before = api.getSelectionState();
    api.advanceTicks(125);
    const after = api.getSelectionState();
    return { before, after };
  });
  expect(selected.after.selectedEntityId).toBe(selected.before.selectedEntityId);
  const left = selected.after.resourceAmount!;
  const original = selected.before.resourceMaxAmount!;
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThan(original);
  await expect(supply).toContainText(`${left} / ${original} food remaining`);
  expect(await supply.evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--supply-left'))))
    .toBeCloseTo(100 * left / original, 3);
  expect(await supply.boundingBox()).toEqual(full);

  // The plant changes only when its bunches thin. Match the projected
  // count to supply through both thresholds in a real game.
  const counts = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const values = [];
    for (let sample = 0; sample < 9; sample++) {
      const state = api.getSelectionState();
      const plant = api.getRenderState().entities.find(e => e.id === state.selectedEntityId);
      values.push([state.resourceAmount!, plant?.berriesPerBunch ?? 3]);
      if (sample < 8) api.advanceTicks(125);
    }
    return values;
  });
  expect(new Set(counts.map(([, n]) => n))).toEqual(new Set([1, 2, 3]));
  for (const [amount, n] of counts) expect(n).toBe(Math.ceil(3 * amount / original));
});

test('a Town Center picked from another replay view stays private until that view returns', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.keyboard.press('h');
  await page.locator('[data-command="train-villager"]').click();
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(20);
    api.replay.openReplayLoadDialog();
  });
  await page.getByTestId('replay-load-live-confirm').click();
  const fog = page.getByTestId('timeline-fog-owner');
  await expect(fog).toBeVisible();
  await fog.click();
  await expect(fog).toContainText('P2');
  const hall = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const tc = api.getRenderState().entities.find(e => e.entityType === 'town-center' && e.owner === 2)!;
    const x = tc.x + (tc.footprintWidth - 1) / 2;
    const y = tc.y + (tc.footprintHeight - 1) / 2;
    api.centerCameraOnWorldPosition(x, y);
    return { id: tc.id, ...api.worldToScreen(x, y) };
  });
  await game.waitForRenderedFrames(page, 2);
  await page.mouse.click(hall.x, hall.y);
  const name = page.locator('[data-selection-name]');
  await expect(name).toHaveText('Town Center');
  expect((await game.getSelectionState(page)).selectedEntityId).toBe(hall.id);
  await fog.click();
  await expect(fog).toContainText('P1');
  // The clipped accessibility label remains in the DOM for an empty panel.
  const panel = page.locator('[data-hud="selection-panel"]');
  await expect(name).toHaveText('No selection');
  await expect(panel).toHaveCSS('pointer-events', 'none');
  await expect(panel.locator('[data-selection-detail], [data-queue-icons]')).toHaveCount(0);
  await expect(panel).not.toContainText('garrisoned');
  await fog.click();
  await expect(name).toHaveText('Town Center');
  expect((await game.getSelectionState(page)).selectedEntityId).toBe(hall.id);
});

test('a replay hides the selected harvest behind fog and restores the updated card', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  // Rewind the live recording we just made. Saving and loading the
  // entire match first added a third world to a two-perspective check.
  // The next case exercises the prior-session path through the menu.
  const bush = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const bush = api.getEconomyState().resources.find(r => r.resourceType === 'berry-bush' && r.baseOwner === 1)!;
    if (!api.selectOwnedUnitsByTypeInRect('villager', 0, 0, 39, 39)
      || !api.issueContextCommand(bush.x, bush.y)) throw new Error('Could not start harvesting');
    api.stepTicks(125);
    api.replay.openReplayLoadDialog();
    return bush;
  });
  await page.getByTestId('replay-load-live-confirm').click();
  const fog = page.getByTestId('timeline-fog-owner');
  const slider = page.getByTestId('timeline-range');
  const supply = page.locator('[data-selection-supply="food"]');
  await expect(fog).toBeVisible();
  await expect(fog).toContainText('P1');
  const tick = () => page.evaluate(() => window.__AOE2_TEST__!.replay.getReplayCurrentTick());
  const end = Number(await slider.getAttribute('max'));
  expect(end).toBeGreaterThanOrEqual(125);
  await slider.press('Home');
  await expect.poll(tick).toBe(0);
  expect(await page.evaluate(({ x, y }) => window.__AOE2_TEST__!.selectEntityAtCell(x, y), bush)).toBe(true);
  await expect(supply).toContainText(`${bush.amount} / ${bush.maxAmount}`);
  await fog.click();
  await expect(fog).toContainText('P2');
  await expect(supply).toHaveCount(0);
  await slider.press('End');
  await expect.poll(tick).toBe(end);
  await expect(supply).toHaveCount(0);
  await fog.click();
  await expect(fog).toContainText('P1');
  const amount = await page.evaluate(() => window.__AOE2_TEST__!.getSelectionState().resourceAmount!);
  expect(amount).toBeLessThan(bush.amount);
  await expect(supply).toContainText(`${amount} / ${bush.maxAmount}`);
  expect(await page.evaluate(() => window.__AOE2_TEST__!.getSelectionState().selectedEntityId)).toBe(bush.id);
});

test('a replay direct click picks a resource using the active fog perspective', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.evaluate(async () => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(10);
    await api.replay.seedPriorSession();
  });
  await page.locator('[data-hud="menu-button"]').click();
  await page.locator('[data-hud="replay-load-button"]').click();
  await page.getByTestId('replay-load-tab-prior').click();
  await page.getByTestId('replay-load-prior-row').first().click();
  const fog = page.getByTestId('timeline-fog-owner');
  const supply = page.locator('[data-selection-supply="food"]');
  await expect(fog).toBeVisible();
  await fog.click();
  await expect(fog).toContainText('P2');
  const other = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    const berry = api.getEconomyState().resources.find(r => r.resourceType === 'berry-bush' && r.baseOwner === 2)!;
    api.centerCameraOnWorldPosition(berry.x, berry.y);
    api.setCameraZoom(1.6);
    return berry;
  });
  await game.waitForRenderedFrames(page, 3);
  await game.clickCell(page, other.x, other.y);
  await expect(supply).toBeVisible();
  expect((await game.getSelectionState(page)).selectedEntityId).toBe(other.id);
});
