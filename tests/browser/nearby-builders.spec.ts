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
  ['mill', 'shared-gathering-berry-bush-fixture', 11, 16, 'foraging'],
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

test('a right-click on a berry bush redirects a Villager in training to that bush', async ({ page }) => {
  const original = await open(page, 'shared-gathering-berry-bush-fixture');
  // The eight starting workers need another House before a ninth can train.
  await game.clickUnit(page, original[0]!.id);
  await page.locator('[data-command="build-house"]').click();
  await game.clickCell(page, 15, 10);
  await game.advanceUntilBuildingComplete(page, 1, 'house', 600);
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  const label = page.locator('[data-selection-detail-value="rally"]');
  await game.clickWorldPosition(page, 12.5, 14.5, 'right');
  await expect(label).toHaveText('12, 14');
  await page.locator('[data-command="train-villager"]').click();
  const bush = (await game.getEconomyState(page)).resources.find(r => r.x === 14 && r.y === 16)!;
  await game.clickUnit(page, bush.id, 'right');
  await expect(label).toHaveText('Berry Bush');
  await expect(page.locator('[data-rally-point]')).toBeVisible();
  // The new worker can spawn on the far side of the Town Center. Follow
  // the first berry, then check that the trip back actually banks food.
  await step(page, 250);
  let economy = await game.getEconomyState(page);
  for (let i = 0; i < 40 && economy.resources.find(r => r.id === bush.id)!.amount === bush.amount; i++) {
    await step(page, 10);
    economy = await game.getEconomyState(page);
  }
  const recruit = economy.units.find(u => u.owner === 1 && u.unitType === 'villager'
    && !original.some(v => v.id === u.id))!;
  const job = await page.evaluate(id => window.__AOE2_TEST__!.getRenderState().entities
    .find(e => e.id === id), recruit.id);
  expect(job).toMatchObject({ activeVerb: 'foraging', workTarget: { id: bush.id } });
  expect(economy.resources.find(r => r.id === bush.id)!.amount).toBeLessThan(bush.amount);
  const before = economy.playerResources[1]!.food;
  await step(page, 600);
  expect((await game.getEconomyState(page)).playerResources[1]!.food).toBeGreaterThan(before);
});
