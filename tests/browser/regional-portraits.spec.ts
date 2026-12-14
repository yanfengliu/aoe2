import { expect, test, type Page } from '@playwright/test';
import { MAX_PLAYERS } from '../../src/game/simulation/playerColors';
import { facadeColumns, facadeRows, facadeTypes } from '../../src/ui/hud/icons/facadeTypes';
import * as game from './helpers/gameTestHelpers';

async function townCenter(page: Page, civilization: string) {
  await game.waitForBootWithSeed(page, 'aoe2-prototype', civilization);
  const chosen = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.setPaused(true);
    const town = api.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    return api.selectEntityAtCell(town.x, town.y);
  });
  expect(chosen).toBe(true);
  return page.locator('[data-selection-unit-icons] [data-portrait="town-center"]');
}

test('the selected town matches its regional skyline and still uses the Town Center command', async ({ page }) => {
  const portrait = await townCenter(page, 'Teutons');
  await expect(portrait).toBeVisible();
  await expect(portrait).toHaveAttribute('data-facade', 'alpineHall', { timeout: 2500 });
  await expect(portrait).toHaveCSS('background-image', /facades\.webp/);
  await expect(page.locator('[data-portrait="villager"]').first()).toBeVisible();
  const box = await portrait.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(48);
});

test('a missing regional sheet leaves the normal building portrait available', async ({ page }) => {
  let requested = false;
  await page.route('**/scenes/facades.webp', async route => {
    requested = true;
    await route.abort();
  });
  const portrait = await townCenter(page, 'Chinese');
  await expect.poll(() => requested, { timeout: 2500 }).toBe(true);
  await expect(portrait).toBeVisible();
  await expect(portrait).toHaveCSS('background-image', /portraits\.webp/);
  await expect(portrait).not.toHaveCSS('background-image', /facades\.webp/);
});

test('each selectable building has a base tile and seven aligned colour layers', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const samples = await page.evaluate(async ({ columns, rows, count, seats }) => {
    const image = new Image();
    image.src = './scenes/facades.webp';
    await image.decode();
    const side = image.naturalWidth / columns;
    if (image.naturalHeight !== side * rows * seats) throw Error('Misaligned portrait grid');
    const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    return Array.from({ length: count }, (_, i) => {
      const tile = (seat: number) => {
        ctx.clearRect(0, 0, side, side);
        ctx.drawImage(image, i % columns * side, (Math.floor(i / columns) + seat * rows) * side,
          side, side, 0, 0, side, side);
        return ctx.getImageData(0, 0, side, side).data;
      };
      const base = tile(0);
      let smallest = side * side, outside = 0;
      for (let seat = 1; seat < seats; seat++) {
        const mask = tile(seat);
        let colored = 0;
        for (let j = 3; j < mask.length; j += 4) {
          if (mask[j]! < 128) continue;
          colored++;
          if (!base[j]) outside++;
        }
        smallest = Math.min(smallest, colored);
      }
      return { smallest, outside };
    });
  }, { columns: facadeColumns, rows: facadeRows, count: facadeTypes.length, seats: MAX_PLAYERS });
  for (const [i, tile] of samples.entries()) {
    expect(tile.outside, facadeTypes[i]).toBe(0);
    expect(tile.smallest, facadeTypes[i]).toBeGreaterThan(0);
  }
});
