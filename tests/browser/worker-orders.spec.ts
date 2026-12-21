import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

async function advance(page: Page, ticks: number) {
  return page.evaluate(count => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(count, 100);
    const state = api.getEconomyState();
    const bush = (y: number) => state.resources.find(r => r.x === 14 && r.y === y)!.amount;
    return {
      original: bush(16),
      flagged: bush(19),
      food: state.playerResources[1]!.food,
      carried: state.villagers.filter(v => v.owner === 1).reduce((sum, v) => sum + v.carriedAmount, 0),
      outside: state.units.filter(u => u.owner === 1 && u.unitType === 'villager').length,
    };
  }, ticks);
}

async function centerOnBushes(page: Page, x = 13, y = 14) {
  const { mapWidth, mapHeight } = await page.evaluate(() => {
    const { mapWidth, mapHeight } = window.__AOE2_TEST__!.getRenderState().frame!;
    return { mapWidth, mapHeight };
  });
  await game.clickMinimapAt(page, x / mapWidth, y / mapHeight);
  await game.waitForRenderedFrames(page, 2);
}

async function startForaging(page: Page) {
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-berry-bush-fixture');
  await centerOnBushes(page);
  const id = await page.evaluate(() => window.__AOE2_TEST__!.getEconomyState().units
    .find(u => u.owner === 1 && u.unitType === 'villager')!.id);
  await game.clickUnit(page, id);
  await game.clickCell(page, 14, 16, 'right');
  const working = await advance(page, 132);
  expect(working.original).toBeLessThan(125);
  expect(working.carried).toBe(125 - working.original);
  expect(working.carried).toBeLessThan(10);
  return working;
}

for (const key of ['f', 'b', 'g']) {
  test(`a forager answers the bell and leaves on ${key.toUpperCase()} for the right bush`, async ({ page }) => {
    const working = await startForaging(page);
    await page.keyboard.press('h');
    await page.keyboard.press('b');
    const early = await advance(page, 1);
    expect(early.outside).toBeGreaterThan(0);
    expect(early.food).toBe(working.food);
    expect(early.carried).toBe(working.carried);
    const resume = page.locator('[data-command="action-back-to-work"]');
    await expect(resume).toBeVisible();
    if (key !== 'b') {
      const inside = await advance(page, 160);
      expect(inside.outside).toBe(0);
      expect(inside.carried).toBe(0);
      expect(inside.food).toBe(working.food + working.carried);
      await expect(page.locator('[data-hud="food"]')).toHaveText(String(inside.food));
      // Keep the second bush above the command card at 800 × 600.
      await centerOnBushes(page, 15, 18);
      await game.clickCell(page, 14, 19, 'right');
      await advance(page, 1);
      await expect(page.locator('[data-selection-detail-value="rally"]')).not.toHaveText('Right-click');
    }
    await page.keyboard.press(key);
    const after = await advance(page, 180);
    await expect(resume).toHaveCount(0);
    expect(after.outside).toBe(8);
    if (key === 'g') {
      expect(after.original).toBe(working.original);
      expect(after.flagged).toBeLessThan(working.flagged);
    } else {
      expect(after.original).toBeLessThan(working.original);
      expect(after.flagged).toBe(working.flagged);
    }
  });
}

test('a right-click on berries from the west stops the Villager on the near edge', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-berry-bush-fixture');
  await centerOnBushes(page, 12, 15);
  const worker = (await game.getEconomyState(page)).units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  const location = async () => (await game.getEconomyState(page)).units.find(u => u.id === worker.id);
  await game.clickUnit(page, worker.id);
  await game.clickCell(page, 10, 16, 'right');
  await advance(page, 130);
  expect(await location()).toMatchObject({ x: 10, y: 16 });
  await game.clickCell(page, 14, 16, 'right');
  const approaching = await advance(page, 39);
  expect(await location()).toMatchObject({ x: 13, y: 16 });
  expect(approaching.carried).toBe(0);
  const working = await advance(page, 36);
  expect(await location()).toMatchObject({ x: 13, y: 16 });
  expect(working.carried).toBe(1);
  expect(working.original).toBe(approaching.original - 1);
  expect(working.flagged).toBe(approaching.flagged);
});

test('right-clicking the Town Center banks a partial load exactly once', async ({ page }) => {
  const working = await startForaging(page);
  await game.clickCell(page, 9, 9, 'right');
  expect((await advance(page, 1)).food).toBe(working.food);
  const after = await advance(page, 160);
  expect(after.food).toBe(working.food + working.carried);
  expect(after.carried).toBe(0);
  expect(after.original).toBe(working.original);
  expect((await advance(page, 40)).food).toBe(after.food);
});


for (const method of ['icon', 'key']) {
  test('a partial deposit via the ' + method + ' resumes the same berry bush', async ({ page }) => {
    const working = await startForaging(page);
    const button = page.locator('[data-command="drop-off"]');
    await expect(button).toBeEnabled();
    await expect(button).toHaveText('');
    await expect(button).toHaveAccessibleName('Drop Off Resources');
    await expect(button).toHaveAttribute('aria-keyshortcuts', 'A');
    await button.hover();
    await expect(page.locator('[data-hud="tooltip"]')).toContainText('return to work');
    if (method === 'key') await page.keyboard.press('a');
    else await button.click();
    const walking = await advance(page, 1);
    expect(walking.food).toBe(working.food);
    // Two walks and one gather cycle. The first pickup is at tick 183.
    const banked = await advance(page, 100);
    expect(banked.food).toBe(working.food + working.carried);
    expect(banked.carried).toBe(0);
    expect(banked.original).toBe(working.original);
    await expect(button).toBeDisabled();
    const after = await advance(page, 100);
    expect(after.food).toBe(banked.food);
    expect(after.carried).toBe(1);
    expect(after.original).toBe(working.original - 1);
    expect(after.flagged).toBe(working.flagged);
  });
}

test('A on the build page places a farm even when the villager carries food', async ({ page }) => {
  await startForaging(page);
  await page.keyboard.press('q');
  await expect(page.locator('[data-command="drop-off"]')).not.toHaveAttribute('aria-keyshortcuts', 'A');
  await page.keyboard.press('a');
  await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Farm');
});

for (const [method, width, height] of [['icon', 640, 560], ['key', 1920, 1080]] as const) {
  test('only the chosen forager seeks shelter via the ' + method + ' and then resumes work', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    const working = await startForaging(page);
    const seek = page.locator('[data-command="seek-shelter"]');
    await expect(seek).toBeEnabled();
    await expect(seek).toHaveAccessibleName('Seek Shelter');
    await expect(seek).toHaveText('');
    await expect(seek).toHaveAttribute('aria-keyshortcuts', 'F');
    await seek.hover();
    const tip = page.locator('[data-hud="tooltip"]');
    await expect(tip).toContainText('Back to Work');
    await expect(tip.locator('kbd')).toHaveAttribute('data-key', 'F');
    if (method === 'icon') await seek.click();
    else await page.keyboard.press('f');
    const walking = await advance(page, 1);
    expect(walking.food).toBe(working.food);
    expect(walking.carried).toBe(working.carried);
    await page.keyboard.press('h');
    await expect(page.locator('[data-command="action-back-to-work"]')).toBeVisible();
    const inside = await advance(page, 160);
    expect(inside.outside).toBe(working.outside - 1);
    expect(inside.carried).toBe(0);
    expect(inside.food).toBe(working.food + working.carried);
    await page.keyboard.press('f');
    const after = await advance(page, 180);
    expect(after.outside).toBe(working.outside);
    expect(after.original).toBeLessThan(working.original);
    expect(after.flagged).toBe(working.flagged);
  });
}

test('F follows the active worker page and the shortcut in hover help', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'builder-cap-fixture');
  await page.keyboard.press('.');
  const seek = page.locator('[data-command="seek-shelter"]');
  const placing = page.locator('[data-placement-mode]');
  for (const [tab, name, key, hook] of [
    ['military', 'Watch Tower', 'w', 'watch-tower'], ['economic', 'Monastery', 'q', 'monastery'],
  ] as const) {
    if (tab === 'military') await page.keyboard.press(key);
    else await page.locator('button[data-build-page="' + tab + '"]').click();
    await expect(seek).not.toHaveAttribute('aria-keyshortcuts', 'F');
    const building = page.locator('[data-command="build-' + hook + '"]');
    await building.hover();
    await expect(page.locator('[data-hud="tooltip"] kbd')).toHaveAttribute('data-key', 'F');
    await page.keyboard.press('f');
    await expect(placing).toHaveText('Placing: ' + name);
    await expect(seek).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(seek).toHaveAttribute('aria-keyshortcuts', 'F');
    await expect(building).toHaveAttribute('data-key', key.toUpperCase() + ' F');
    await expect(placing).toHaveCount(0);
  }
});

for (const [key, tab] of [['q', 'economic'], ['w', 'military']] as const) {
  test('Escape closes the ' + tab + ' shortcuts and F shelters the same worker', async ({ page }) => {
    const working = await startForaging(page);
    const seek = page.locator('[data-command="seek-shelter"]');
    const group = page.locator('[data-command-group="build"]');
    const before = (await game.getSelectionState(page)).selectedEntityIds;
    if (key === 'q') await page.keyboard.press(key);
    else await page.locator('button[data-build-page="military"]').click();
    await expect(group).toHaveAttribute('data-build-page-chosen', 'true');
    await expect(seek).not.toHaveAttribute('aria-keyshortcuts', 'F');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-hud="game-menu"]')).toBeHidden();
    await expect(group).toHaveAttribute('data-build-page', tab);
    await expect(group).toHaveAttribute('data-build-page-chosen', 'false');
    await expect(seek).toHaveAttribute('aria-keyshortcuts', 'F');
    expect((await game.getSelectionState(page)).selectedEntityIds).toEqual(before);
    await page.keyboard.press('f');
    await expect(page.locator('[data-placement-mode]')).toHaveCount(0);
    const inside = await advance(page, 160);
    expect(inside.outside).toBe(working.outside - 1);
    expect(inside.food).toBe(working.food + working.carried);
  });
}

for (const method of ['picture', 'key']) {
  test('Stop by ' + method + ' holds a partial load in place and clears follow-up work', async ({ page }) => {
    const working = await startForaging(page);
    const stop = page.locator('[data-command="stop"]');
    await expect(stop).toHaveAttribute('aria-keyshortcuts', 'G');
    await expect(stop).toHaveAccessibleName('Stop');
    await expect(stop).toHaveText('');
    await page.keyboard.down('Shift');
    try { await game.clickCell(page, 14, 19, 'right'); }
    finally { await page.keyboard.up('Shift'); }
    if (method === 'key') await page.keyboard.press('g');
    else {
      await stop.hover();
      await expect(page.locator('[data-hud="tooltip"]')).toContainText('Stop');
      await stop.click();
    }
    expect(await advance(page, 180)).toEqual(working);
    await game.clickCell(page, 14, 16, 'right');
    const resumed = await advance(page, 60);
    expect(resumed.original).toBeLessThan(working.original);
    expect(resumed.flagged).toBe(working.flagged);
  });
}

test('G respects the active build page before and after unlocking the Bombard Tower', async ({ page }) => {
  test.setTimeout(60_000);
  await game.waitForBootWithSeed(page, 'university-imperial-fixture', 'Byzantines');
  await page.evaluate(() => window.__AOE2_TEST__!.setPaused(true));
  const town = await game.getEconomyState(page);
  const worker = town.units.find(u => u.unitType === 'villager' && u.owner === 1)!;
  const college = town.buildings.find(b => b.buildingType === 'university')!;
  const stop = page.locator('[data-command="stop"]');
  const mode = page.locator('[data-placement-mode]');
  await game.clickUnit(page, worker.id);
  await expect(stop).toHaveAttribute('aria-keyshortcuts', 'G');
  await page.keyboard.press('q');
  await expect(stop).not.toHaveAttribute('aria-keyshortcuts', 'G');
  await page.keyboard.press('g');
  await expect(mode).toHaveText('Placing: University');
  await page.keyboard.press('Escape');
  await expect(stop).toHaveAttribute('aria-keyshortcuts', 'G');
  await page.keyboard.press('w');
  await page.keyboard.press('g');
  await expect(mode).toHaveCount(0);
  await expect(stop).not.toHaveAttribute('aria-keyshortcuts', 'G');
  await page.keyboard.press('Escape');
  await expect(stop).toHaveAttribute('aria-keyshortcuts', 'G');

  await game.clickUnit(page, college.id);
  await page.locator('[data-command="research-bombard-tower-unlock"]').click();
  await page.evaluate(() => {
    for (let i = 0; i < 7; i++) window.__AOE2_TEST__!.stepTicks(100, 100);
  });
  await game.clickUnit(page, worker.id);
  await page.keyboard.press('w');
  await expect(page.locator('[data-command="build-bombard-tower"]')).toHaveAttribute('aria-keyshortcuts', 'G');
  await page.keyboard.press('g');
  await expect(mode).toHaveText('Placing: Bombard Tower');
  await page.keyboard.press('Escape');
  await expect(stop).toHaveAttribute('aria-keyshortcuts', 'G');
});
