import { expect, test, type Page } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

async function open(page: Page, seed: string) {
  // The full route fits above the panel at this size. The 1600 × 900
  // software-rendered version spent 20.7 seconds on one hosted runner.
  await page.setViewportSize({ width: 1024, height: 768 });
  await game.waitForPausedBootWithSeed(page, seed);
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(11, 14));
  await game.waitForRenderedFrames(page, 2);
  return (await game.getEconomyState(page)).units.filter(u => u.owner === 1 && u.unitType === 'villager');
}

async function step(page: Page, count: number) {
  await page.evaluate(n => window.__AOE2_TEST__!.stepTicks(n, 100), count);
}

for (const queue of [false, true]) {
  test((queue ? 'Shift placement follows' : 'new placement replaces') + ' a waypoint between two houses', async ({ page }) => {
    const [first] = await open(page, 'auto-mine-camp-fixture');
    await game.clickUnit(page, first!.id);
    const house = page.locator('[data-command="build-house"]');
    await house.click();
    await game.clickCell(page, 10, 14);
    await step(page, 2);
    await page.keyboard.down('Shift');
    try { await game.clickCell(page, 5, 15, 'right'); }
    finally { await page.keyboard.up('Shift'); }
    await step(page, 2);
    await house.click();
    if (queue) await page.keyboard.down('Shift');
    try { await game.clickCell(page, 13, 14); }
    finally { if (queue) await page.keyboard.up('Shift'); }
    const events = await page.evaluate(id => {
      const api = window.__AOE2_TEST__!;
      const seen = new Set<string>();
      for (let tick = 0; tick < 900; tick += 3) {
        api.stepTicks(3, 100);
        const { units, buildings } = api.getEconomyState();
        const worker = units.find(u => u.id === id)!;
        if (worker.x === 5 && worker.y === 15) seen.add('waypoint');
        for (const site of buildings) {
          if (site.buildingType === 'house' && site.isComplete) seen.add('house-' + site.x);
        }
      }
      return [...seen];
    }, first!.id);
    expect(events).toEqual(queue
      ? ['house-10', 'waypoint', 'house-13']
      : ['house-13', 'house-10']);
  });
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
    const active = await page.evaluate(id => {
      const api = window.__AOE2_TEST__!;
      for (let tick = 0; tick <= 100; tick += 10) {
        if (tick) api.stepTicks(10, 100);
        const verb = api.getRenderState().entities.find(e => e.id === id)?.activeVerb;
        if (verb) return verb;
      }
      return null;
    }, builder!.id);
    expect(active).toBe(verb);
  });
}

test('a House frees space for the ninth Villager at a crowded Town Center', async ({ page }) => {
  const original = await open(page, 'shared-gathering-berry-bush-fixture');
  // The eight starting workers need another House before a ninth can train.
  await game.clickUnit(page, original[0]!.id);
  await page.locator('[data-command="build-house"]').click();
  await game.clickCell(page, 15, 10);
  await game.advanceUntilBuildingComplete(page, 1, 'house', 600);
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  await page.locator('[data-command="train-villager"]').click();
  await step(page, 250);
  const crew = (await game.getEconomyState(page)).units.filter(u => u.owner === 1 && u.unitType === 'villager');
  expect(original).toHaveLength(8);
  expect(crew).toHaveLength(9);
});

test('a right-click on a berry bush redirects a Villager in training to that bush', async ({ page }) => {
  // The normal opening has a free place. Both targets are visible after H.
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const start = await game.getEconomyState(page);
  const original = start.units.filter(u => u.owner === 1 && u.unitType === 'villager');
  await page.keyboard.press('h');
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  const label = page.locator('[data-selection-detail-value="rally"]');
  await game.clickWorldPosition(page, 7.5, 11.5, 'right');
  await expect(label).toHaveText('7, 11');
  await page.locator('[data-command="train-villager"]').click();
  const bush = start.resources.find(r => r.resourceType === 'berry-bush' && r.x === 5 && r.y === 10)!;
  await step(page, 25);
  expect((await game.getSelectionState(page)).queue).toHaveLength(1);
  await game.clickUnit(page, bush.id, 'right');
  await expect(label).toHaveText('Berry Bush');
  await expect(page.locator('[data-rally-point]')).toBeVisible();
  // The new worker can spawn on the far side of the Town Center. Follow
  // the first berry, then check that the trip back actually banks food.
  // Keep the wait inside the page. Only the recruit's job, the berries
  // left on that bush and the two stockpile readings need cross to Node.
  const result = await page.evaluate(({ workers, target, amount }) => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(225, 100);
    const berries = () => api.getEconomyState().resources.find(r => r.id === target)!.amount;
    for (let i = 0; i < 40 && berries() === amount; i++) api.stepTicks(10, 100);
    const economy = api.getEconomyState();
    const recruit = economy.units.find(u => u.owner === 1 && u.unitType === 'villager' && !workers.includes(u.id));
    const job = api.getRenderState().entities.find(e => e.id === recruit?.id);
    const left = berries();
    const before = economy.playerResources[1]!.food;
    api.stepTicks(400, 100);
    return { job, left, before, after: api.getEconomyState().playerResources[1]!.food };
  }, { workers: original.map(v => v.id), target: bush.id, amount: bush.amount });
  expect(result.job).toMatchObject({ activeVerb: 'foraging', workTarget: { id: bush.id } });
  expect(result.left).toBeLessThan(bush.amount);
  expect(result.after).toBeGreaterThan(result.before);
});
