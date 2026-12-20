import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function open(page: Page, seed: string) {
  await page.setViewportSize({ width: 1600, height: 900 });
  await game.waitForPausedBootWithSeed(page, seed);
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(11, 14));
  await game.waitForRenderedFrames(page, 2);
  return (await game.getEconomyState(page)).units.filter(u => u.owner === 1 && u.unitType === 'villager');
}

async function step(page: Page, count: number) {
  await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), count);
}

test('two separate house orders end with both villagers building the second house', async ({ page }) => {
  const [first, , second] = await open(page, 'auto-mine-camp-fixture');
  await game.clickUnit(page, first!.id);
  await page.locator('[data-command="build-house"]').click();
  await game.clickCell(page, 10, 14);
  await step(page, 130);
  await game.clickUnit(page, second!.id);
  await page.keyboard.press('q');
  await page.keyboard.press('q');
  await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');
  await game.clickCell(page, 13, 14);
  await step(page, 190);
  const houses = (await game.getEconomyState(page)).buildings.filter(s => s.buildingType === 'house');
  expect(houses.map(s => s.isComplete)).toEqual([true, false]);
  const crew = await page.evaluate(site => window.__AOE2_TEST__!.getRenderState().entities
    .filter(e => e.activeVerb === 'building' && e.workTarget?.id === site).map(e => e.id), houses[1]!.id);
  expect(crew.sort()).toEqual([first!.id, second!.id].sort());
  await step(page, 180);
  expect((await game.getEconomyState(page)).buildings.find(s => s.id === houses[1]!.id)?.isComplete).toBe(true);
});

for (const [type, seed, x, y, verb] of [
  ['farm', 'auto-mine-camp-fixture', 10, 14, 'farming'],
  ['lumber-camp', 'shared-gathering-tree-fixture', 11, 16, 'chopping'],
] as const) {
  test('placing a ' + type + ' by mouse also starts ' + verb, async ({ page }) => {
    const [builder] = await open(page, seed);
    await game.clickUnit(page, builder!.id);
    await page.locator('[data-command="build-' + type + '"]').click();
    await game.clickCell(page, x, y);
    await game.advanceUntilBuildingComplete(page, 1, type, 800);
    const activity = () => page.evaluate(id => window.__AOE2_TEST__!.getRenderState().entities
      .find(e => e.id === id)?.activeVerb, builder!.id);
    let active = await activity();
    for (let i = 0; i < 10 && !active; i++) {
      await step(page, 10);
      active = await activity();
    }
    expect(active).toBe(verb);
  });
}
