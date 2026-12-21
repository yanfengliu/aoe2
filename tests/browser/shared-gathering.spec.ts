import { expect, test, type Page } from '@playwright/test';

import {
  SHARED_GATHERING_SEED,
  SHARED_OPENING,
  SHARED_PILE_SEED,
} from '../../src/game/simulation/fixtures/economyBasics/sharedGathering';
import * as game from './helpers/gameTestHelpers';

// Work 145: DE's opening, by real clicks on the paused shared-gathering
// fixture (spec §6.4, "Several villagers on one node"). A double-click on a
// villager takes the six on screen and a right-click on the sheep under the
// Town Center sends them onto it; all six eat it together, and when it runs
// out all six go on to the next sheep, as DE's shepherds do ("After depleting
// a Sheep, Shepherds will automatically go to another Sheep", Update 108769
// hotfix 109739). Until work 145 a rule cap split them: the first four took
// the next sheep and the other two a third one.
// BOUND: one fixture at the suite's 800x600 and boot framing, six villagers,
// three sheep; who eats is read from the economy (tasks and sheep food), as a
// player reads it from the sheep's food and the villagers' work.
type Economy = Awaited<ReturnType<typeof game.getEconomyState>>;

async function sheepFood(page: Page): Promise<{ a: number; b: number; c: number; ids: { a: number; b: number; c: number } }> {
  const economy = await game.getEconomyState(page);
  const at = (cell: { x: number; y: number }) => economy.resources
    .find((resource) => resource.resourceType === 'sheep' && resource.x === cell.x && resource.y === cell.y);
  const a = at(SHARED_OPENING.A);
  const b = at(SHARED_OPENING.B);
  const c = at(SHARED_OPENING.C);
  return {
    a: a?.amount ?? 0,
    b: b?.amount ?? -1,
    c: c?.amount ?? -1,
    ids: { a: a?.id ?? -1, b: b?.id ?? -1, c: c?.id ?? -1 },
  };
}

const eating = (economy: Economy): number => economy.units
  .filter((unit) => unit.owner === 1 && unit.unitType === 'villager' && unit.task === 'gathering').length;

async function step(page: Page, ticks: number): Promise<void> {
  await page.evaluate((ticks) => { window.__AOE2_TEST__!.stepTicks(ticks, 100); }, ticks);
}

test('six villagers eat one sheep under the Town Center together, and all six go on to the next sheep', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, SHARED_GATHERING_SEED);
  const start = await sheepFood(page);
  expect(start).toMatchObject({ a: 100, b: 100, c: 100 });

  const villagers = (await game.getEconomyState(page)).units
    .filter((unit) => unit.owner === 1 && unit.unitType === 'villager').map((unit) => unit.id);
  expect(villagers).toHaveLength(6);
  const point = await game.getUnitClickPoint(page, villagers[0]!);
  await page.mouse.move(point.x, point.y);
  await page.mouse.dblclick(point.x, point.y);
  await expect(page.locator('[data-selection-name]')).toHaveText('6 Villagers Selected');
  await game.clickUnit(page, start.ids.a, 'right');

  // All six at the sheep at once, eating only it.
  let together = 0;
  for (let ticks = 0; ticks < 300 && together < 6; ticks += 10) {
    await step(page, 10);
    together = Math.max(together, eating(await game.getEconomyState(page)));
  }
  expect(together, 'the six never ate together').toBe(6);
  const whileOnA = await sheepFood(page);
  expect(whileOnA.a).toBeLessThan(100);
  expect([whileOnA.b, whileOnA.c]).toEqual([100, 100]);

  // Sheep A runs out; every shepherd goes on to B, and C is never touched.
  for (let ticks = 0; ticks < 1_500 && (await sheepFood(page)).a > 0; ticks += 10) await step(page, 10);
  expect((await sheepFood(page)).a, 'sheep A was never eaten').toBe(0);
  let togetherOnB = 0;
  for (let ticks = 0; ticks < 400; ticks += 10) {
    await step(page, 10);
    togetherOnB = Math.max(togetherOnB, eating(await game.getEconomyState(page)));
  }
  const afterA = await sheepFood(page);
  expect(afterA.b, 'nobody went on to the next sheep').toBeLessThan(100);
  expect(afterA.c, 'a shepherd went to a third sheep instead of the next one').toBe(100);
  expect(togetherOnB, 'the six never ate the next sheep together').toBe(6);
});

test('a right click on a live sheep shows the stroke, then the carcass, then food', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-sheep-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 14));
  const start = await game.getEconomyState(page);
  const villager = start.units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
  const sheep = start.resources.find(r => r.resourceType === 'sheep' && r.x === 14 && r.y === 16)!;
  await game.clickUnit(page, villager);
  await game.clickUnit(page, sheep.id, 'right');
  const read = () => page.evaluate(({ actor, target }) => {
    const state = window.__AOE2_TEST__!.getRenderState();
    const worker = state.entities.find(e => e.id === actor);
    return {
      verb: worker?.activeVerb,
      alive: state.entities.find(e => e.id === target)?.wildlifeAlive,
      tick: state.tick,
      hit: worker?.strikeTick,
    };
  }, { actor: villager, target: sheep.id });
  await step(page, 64);
  const windup = await read();
  expect(windup).toMatchObject({ alive: true, verb: 'striking' });
  await expect(page.locator('[data-selection-activity]')).toHaveText('Slaughtering Sheep');
  await step(page, windup.hit! - windup.tick - 1);
  expect((await read()).alive).toBe(true);
  await step(page, 1);
  expect(await read()).toMatchObject({ alive: false, verb: 'butchering' });
  await expect(page.locator('[data-selection-activity]')).toHaveText('Gathering food');
  const food = async () => (await game.getEconomyState(page)).resources.find(r => r.id === sheep.id)!.amount;
  expect(await food()).toBe(sheep.amount);
  await step(page, 30);
  expect(await food()).toBeLessThan(sheep.amount);
});

test('a player can still click the carcass between eight working villagers', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-sheep-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 14));
  await game.waitForRenderedFrames(page, 2);
  const start = await game.getEconomyState(page);
  const villager = start.units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
  const sheep = start.resources.find(r => r.resourceType === 'sheep' && r.x === 14 && r.y === 16)!;
  const first = await game.getUnitClickPoint(page, villager);
  await page.mouse.dblclick(first.x, first.y);
  await expect(page.locator('[data-selection-name]')).toHaveText('8 Villagers Selected');
  await game.clickUnit(page, sheep.id, 'right');
  await step(page, 87);
  await game.waitForRenderedFrames(page, 2);
  expect(eating(await game.getEconomyState(page))).toBe(8);

  // Click the middle of the actual body. The sheep stands off the tile
  // centre and a search for uncovered pixels could miss an obstruction.
  const point = await page.evaluate(id => {
    const api = window.__AOE2_TEST__!;
    const body = api.getDisplayedEntities().find(e => e.id === id)!;
    return api.worldToScreen(body.x, body.y);
  }, sheep.id);
  await page.mouse.click(point.x, point.y - 4);
  await expect(page.locator('[data-selection-name]')).toHaveText('Sheep');
});

test('right-click a standing tree and continue gathering at its own stump', async ({ page }) => {
  // Fit both drawn targets and the two workers above the HUD in the default viewport.
  await game.waitForPausedBootWithSeed(page, 'shared-gathering-tree-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(14, 16));
  await game.waitForRenderedFrames(page, 2);
  const start = await game.getEconomyState(page);
  const villagers = start.units.filter(u => u.owner === 1 && u.unitType === 'villager');
  const tree = start.resources.find(r => r.resourceType === 'tree' && r.x === 14 && r.y === 16)!;
  const read = () => page.evaluate(id => {
    const views = window.__AOE2_TEST__!.getRenderState().entities;
    const target = views.find(e => e.id === id);
    return {
      logs: target?.woodPile ?? 0,
      workers: views.filter(e => e.workTarget?.id === id && e.activeVerb === 'chopping').map(e => e.id),
    };
  }, tree.id);
  await game.clickUnit(page, villagers[0]!.id);
  await game.clickUnit(page, tree.id, 'right');
  await step(page, 77);
  await expect(page.locator('[data-selection-activity]')).toHaveText('Felling Tree');
  expect(await read()).toEqual({ logs: 0, workers: [villagers[0]!.id] });
  await step(page, 25); // Last falling frame. The tool has not gathered anything yet.
  await expect(page.locator('[data-selection-activity]')).toHaveText('Felling Tree');
  await step(page, 1);
  await expect(page.locator('[data-selection-activity]')).toHaveText('Gathering wood');
  await step(page, 34);
  expect(await read()).toEqual({ logs: 3, workers: [villagers[0]!.id] });
  await game.waitForRenderedFrames(page, 1);
  await game.clickUnit(page, villagers[1]!.id);
  await game.clickUnit(page, tree.id, 'right');
  await step(page, 105);
  expect((await read()).workers.sort()).toEqual(villagers.slice(0, 2).map(v => v.id).sort());
  expect((await game.getEconomyState(page)).resources.find(r => r.id === tree.id)?.amount).toBeLessThan(97);
});

test('a Shift click picks the next tree even when the first is inside a dense forest', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await game.waitForPausedBootWithSeed(page, SHARED_PILE_SEED);
  await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.centerCameraOnWorldPosition(20, 22);
    api.setCameraZoom(1.75);
  });
  await game.waitForRenderedFrames(page, 2);
  const { units, resources } = await game.getEconomyState(page);
  const worker = units.find(u => u.unitType === 'villager' && u.x === 17 && u.y === 21)!;
  const tree = (x: number, y: number) => resources.find(r => r.resourceType === 'tree' && r.x === x && r.y === y)!;
  const first = tree(21, 21), chosen = tree(20, 25), nearest = tree(20, 21);
  await game.clickUnit(page, worker.id);
  await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
  const inside = await game.getUnitClickPoint(page, first.id);
  expect(inside.onTop).toBe(true);
  await game.clickCanvasAtPoint(page, inside, 'right');
  await page.keyboard.down('Shift');
  try {
    await game.clickUnit(page, chosen.id, 'right');
  } finally {
    await page.keyboard.up('Shift');
  }
  await step(page, 220);
  const after = await game.getEconomyState(page);
  const remaining = (id: number) => after.resources.find(r => r.id === id)?.amount;
  expect(remaining(first.id)).toBe(first.amount);
  expect(remaining(nearest.id)).toBe(nearest.amount);
  expect(remaining(chosen.id)).toBeLessThan(chosen.amount);
});
