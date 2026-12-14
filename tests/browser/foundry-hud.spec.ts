import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';
import { MAX_PLAYERS } from '../../src/game/simulation/playerColors';
import { portraitColumns, portraitRows, portraitTypes } from '../../src/ui/hud/icons/portraitTypes';

test('portrait markings match the base grid and stay off unpainted surfaces', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  const count = await page.evaluate(async ({ columns, rows, types, seats }) => {
    const load = async (name: string) => {
      const image = new Image();
      image.src = './scenes/' + name + '.webp';
      await image.decode();
      return image;
    };
    const base = await load('portraits');
    const side = base.naturalWidth / columns;
    const scratch = Object.assign(document.createElement('canvas'), { width: side, height: side });
    const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
    const changed = (image: HTMLImageElement, type: string) => {
      const i = types.indexOf(type);
      if (i < 0) throw new Error('Missing roster tile ' + type);
      ctx.clearRect(0, 0, side, side);
      ctx.drawImage(image, -i % columns * side, -Math.floor(i / columns) * side);
      const data = ctx.getImageData(0, 0, side, side).data;
      let ink = 0;
      for (let p = 3; p < data.length; p += 4) if (data[p]! > 16) ink++;
      return ink;
    };
    const samples = [];
    for (const seat of seats) {
      const image = await load('team-' + seat);
      if (!Number.isInteger(side) || image.width !== side * columns || image.height !== side * rows) {
        throw new Error('Misaligned player layer ' + seat);
      }
      samples.push({
        seat,
        tree: changed(image, 'tree'), wool: changed(image, 'sheep'), roof: changed(image, 'town-center'),
        uniforms: ['villager', 'farmer', 'matron', 'scout'].map(type => changed(image, type)),
      });
    }
    return samples;
  }, {
    columns: portraitColumns, rows: portraitRows, types: [...portraitTypes] as string[],
    seats: Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => i).filter(i => i !== 1),
  });
  expect(count).toHaveLength(MAX_PLAYERS);
  for (const sample of count) {
    expect(sample.tree).toBe(0);
    expect(sample.wool).toBeGreaterThan(0);
    for (const painted of [sample.roof, ...sample.uniforms]) {
      if (sample.seat === 0) expect(painted).toBe(0);
      else expect(painted).toBeGreaterThan(0);
    }
  }
});

for (const width of [800, 1280]) {
  test(`a small selection identifies actual workers and the clicked portrait survives at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await game.waitForPausedBootWithSeed(page, 'boar-hunt-fixture');
    expect(await page.evaluate(() => window.__AOE2_TEST__!.selectUnitsInBox(12, 7, 14, 9))).toBe(true);
    const members = page.locator('[data-selection-member]');
    await expect(members).toHaveCount(6);
    const art = members.locator('[data-portrait="villager"]');
    await expect(art.first()).toBeVisible();
    const cells = await members.evaluateAll(items => items.map(item => {
      const face = item.querySelector<HTMLElement>('[data-portrait]')!;
      return {
        id: Number((item as HTMLElement).dataset.selectionMember),
        pose: face.dataset.appearance, sprite: getComputedStyle(face).backgroundPosition,
        width: face.getBoundingClientRect().width,
      };
    }));
    expect(Math.min(...cells.map(cell => cell.width))).toBeGreaterThanOrEqual(36);
    expect(new Set(cells.map(cell => cell.sprite)).size).toBe(3);
    for (const cell of cells) expect(cell.pose).toBe(['farmer', 'matron', 'villager'][cell.id % 3]);
    const selected = cells.find(cell => cell.pose === 'matron')!;
    await page.locator(`[data-selection-member="${selected.id}"]`).click();
    const single = page.locator('[data-selection-unit-icons] [data-portrait="villager"]');
    await expect(members).toHaveCount(0);
    await expect(single).toHaveCount(1);
    await expect(single).toHaveAttribute('data-appearance', 'matron');
    await expect(single).toHaveCSS('background-position', selected.sprite);
    expect(await page.evaluate(() => window.__AOE2_TEST__!.getSelectionState().selectedEntityIds)).toEqual([selected.id]);
  });
}

for (const width of [640, 701, 800, 1280]) {
  test(`group portraits use spare space without shifting orders at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
    let stance: number[] | undefined;
    for (const [across, down] of [[8, 8], [4, 8], [6, 5], [7, 3], [5, 3], [7, 2], [8, 1], [7, 1], [6, 1], [2, 1]]) {
      const count = Math.min(60, across * down);
      expect(await page.evaluate(([w, h]) => window.__AOE2_TEST__!.selectUnitsInBox(20, 20, 19 + w, 19 + h), [across, down])).toBe(true);
      const group = page.locator('[data-selection-group]');
      await expect(group.locator('[data-selection-member]')).toHaveCount(count);
      const view = await group.evaluate(grid => {
        const slots = [...grid.children].map(icon => icon.getBoundingClientRect());
        const band = grid.getBoundingClientRect();
        const tile = document.querySelector('[data-command^="stance-"]')!.getBoundingClientRect();
        const title = document.querySelector('[data-selection-name]')!.getBoundingClientRect();
        return {
          inside: slots.every(s => s.top >= band.top && s.bottom <= band.bottom && s.left >= band.left && s.right <= band.right),
          title: title.width,
          lastRow: slots.filter(s => s.top === slots.at(-1)!.top).length,
          size: slots[0].width,
          stance: [tile.left, tile.top, tile.width, tile.height],
        };
      });
      expect(view.inside, String(count)).toBe(true);
      expect(view.title, 'the group name has space beside or above the grid').toBeGreaterThanOrEqual(115);
      if (count <= 30) expect(view.lastRow, String(count)).toBeGreaterThan(1);
      expect(view.size, String(count)).toBeGreaterThanOrEqual(count <= 6 ? 40 : count <= 14 ? 28 : count <= 30 ? 24 : 18);
      stance ??= view.stance;
      expect(view.stance, String(count)).toEqual(stance);
    }
  });
}

// Stress only the name, keeping the actual militia grid and orders. Read the
// short and long cases in one task so the next HUD refresh cannot change it.
for (const width of [640, 800, 1120]) {
  test(`a long group name leaves all portraits and orders in place at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 560 });
    await game.waitForPausedBootWithSeed(page, 'selection-cap-fixture');
    await page.evaluate(async () => { await document.fonts.ready; });
    for (const [across, down] of [[8, 8], [6, 5], [7, 4]]) {
      const count = Math.min(60, across * down);
      expect(await page.evaluate(([w, h]) => window.__AOE2_TEST__!.selectUnitsInBox(20, 20, 19 + w, 19 + h), [across, down])).toBe(true);
      await expect(page.locator('[data-selection-member]')).toHaveCount(count);
      const result = await page.locator('[data-selection-name]').evaluate((title, n) => {
        const panel = document.querySelector<HTMLElement>('[data-hud="selection-panel"]')!;
        const icons = [...panel.querySelectorAll('[data-selection-member]')];
        const stance = panel.querySelector('[data-command^="stance-"]')!;
        const original = title.textContent;
        const before = stance.getBoundingClientRect();
        title.textContent = n + ' Elite Throwing Axemen Selected';
        const after = stance.getBoundingClientRect();
        const area = panel.getBoundingClientRect();
        const visible = icons.every(icon => {
          const r = icon.getBoundingClientRect();
          return r.top >= area.top && r.bottom <= area.bottom && r.left >= area.left && r.right <= area.right
            && icon.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
        const overflow = panel.scrollHeight - panel.clientHeight;
        const tooltip = title.getAttribute('data-tooltip');
        title.textContent = original;
        return { visible, overflow, caption: tooltip === original, steady: after.x === before.x && after.y === before.y };
      }, count);
      expect(result, `${count} units`).toEqual({ visible: true, overflow: 0, caption: true, steady: true });
    }
  });
}

for (const [width, height] of [[800, 600], [1280, 720]]) {
  test(`the world stays clickable under an empty selection and the command tiles use local portraits at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    // Set a 5:3 viewport to put playable ground underneath the top strip.
    await page.setViewportSize({ width, height: width * 3 / 5 });
    const strip = await page.locator('.hud-chips').evaluate(chips => {
      const box = chips.getBoundingClientRect();
      const world = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
      const menu = document.querySelector('[data-hud="menu-button"]')!.getBoundingClientRect();
      const right = Math.min(menu.left, world.right);
      const y = Math.max(world.top + 2, box.y + box.height / 2);
      return {
        clear: right - box.right,
        open: document.elementFromPoint((box.right + right) / 2, y)?.tagName,
        aboveMenu: y < menu.bottom,
        time: document.querySelector('[data-hud="time"]')!.getBoundingClientRect().right <= box.right,
      };
    });
    // Transparent space between the counters and the menu belongs to the map.
    expect(strip.clear).toBeGreaterThanOrEqual(24);
    expect(strip).toMatchObject({ open: 'CANVAS', aboveMenu: true, time: true });
    await page.setViewportSize({ width, height });
    const panel = page.locator('[data-hud="selection-panel"]');
    await expect(panel.locator('[data-selection-name]')).toHaveText('No selection');
    // Wide windows have gutters at the sides of the 5:3 world canvas.
    const empty = await panel.evaluate(el => {
      const box = el.getBoundingClientRect();
      const world = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
      const x = Math.max(box.left, world.left) + 20;
      return { top: box.top, height: box.height, x, open: document.elementFromPoint(x, box.y + box.height * .6)?.tagName };
    });
    expect(empty.open).toBe('CANVAS');

    expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
    const town = panel.locator('[data-selection-unit-icons] [data-portrait="town-center"]');
    const train = panel.locator('[data-command="train-villager"] [data-portrait="villager"]');
    await expect(town).toBeVisible();
    await expect(train).toBeVisible();
    await expect(town).toHaveCSS('background-image', /portraits\.webp/);
    const loaded = await town.evaluate(async el => {
      const image = new Image();
      image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
      await image.decode();
      return image.naturalWidth > 0 && image.naturalHeight > 0 && new URL(image.src).origin === location.origin;
    });
    expect(loaded).toBe(true);
    const occupied = await panel.evaluate((el, x) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, height: box.height, hit: el.contains(document.elementFromPoint(x, box.y + box.height * .6)) };
    }, empty.x);
    expect(occupied).toEqual({ top: empty.top, height: empty.height, hit: true });
    if (width > 1120) {
      const gap = await panel.evaluate(el => {
        const deck = el.querySelector('.hud-command-deck')!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const x = deck.left + deck.width / 2;
        return {
          clear: deck.top - box.top,
          hit: document.elementFromPoint(x, (deck.top + box.top) / 2)?.tagName,
        };
      });
      expect(gap.clear).toBeGreaterThan(38);
      expect(gap.hit).toBe('CANVAS');
    }
    await panel.locator('[data-command="train-villager"]').click();
    // A paused human order enters production at the next simulation tick.
    await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(1));
    await expect(panel.locator('[data-portrait="villager"]')).toHaveCount(2);
  });
}

function signal() {
  let resolve!: () => void;
  const promise = new Promise<void>(ready => { resolve = ready; });
  return { promise, resolve };
}

for (const delayed of [true, false]) {
  test(`a ${delayed ? 'delayed' : 'missing'} portrait sheet keeps the clicked train target in place`, async ({ page }) => {
    await page.setViewportSize({ width: delayed ? 1280 : 800, height: delayed ? 720 : 600 });
    const loaded = signal();
    const request = signal();
    await page.route('**/scenes/portraits.webp', async route => {
      request.resolve();
      await loaded.promise;
      if (delayed) await route.continue();
      else await route.abort();
    });
    await page.goto('/?seed=aoe2-prototype', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__AOE2_TEST__?.isBooted());
    await page.evaluate(() => window.__AOE2_TEST__!.setPaused(true));
    await request.promise;
    try {
      expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
      const train = page.locator('[data-command="train-villager"]');
      const fallback = train.locator('svg');
      await expect(fallback).toBeVisible();
      const before = await train.boundingBox();
      loaded.resolve();
      await page.waitForLoadState('load');
      if (delayed) {
        await expect(train.locator('.hud-portrait')).toBeVisible();
        await expect(fallback).toBeHidden();
      } else {
        await expect(fallback).toBeVisible();
        await expect(train.locator('.hud-portrait')).toBeHidden();
      }
      expect(await train.boundingBox()).toEqual(before);
      await train.click();
      await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(1));
      await expect(page.locator('[data-queue-entry="villager"]')).toHaveCount(1);
    } finally {
      loaded.resolve();
    }
  });
}

for (const [width, height] of [[800, 600], [1280, 720]]) {
  test(`markers and replay leave the minimap usable at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    await page.evaluate(async () => {
      const game = window.__AOE2_TEST__!;
      await game.advanceTicks(32, 100);
      await game.replay.seedPriorSession();
      game.setPaused(true);
    });
    await page.keyboard.press('h');
    await expect(page.locator('[data-command="train-villager"]')).toBeVisible();
    const map = page.locator('.hud-panel--map');
    const normal = await map.boundingBox();
    await page.keyboard.press('Alt+l');
    await page.getByTestId('marker-list-prior-toggle').click();
    const panel = page.getByTestId('marker-list-panel');
    await expect(panel.getByTestId('marker-list-prior-export').first()).toBeVisible();
    expect(await map.boundingBox()).toEqual(normal);
    const gaps = await panel.evaluate(el => {
      const box = el.getBoundingClientRect();
      const area = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return [
        box.top - area('.hud-bar').bottom,
        area('.hud-panel--map').top - box.bottom,
        area('.hud-panel--selection').top - box.bottom,
      ];
    });
    expect.soft(Math.min(...gaps)).toBeGreaterThanOrEqual(6);
    const toggle = panel.getByTestId('marker-list-prior-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByTestId('marker-list-prior-export').first()).toBeHidden();
    await page.keyboard.press('Alt+l');
    await page.evaluate(() => window.__AOE2_TEST__!.replay.openReplayLoadDialog());
    await page.getByTestId('replay-load-tab-prior').click();
    const firstFrame = page.evaluate(() => new Promise<number>(resolve => {
      function check() {
        const timeline = document.querySelector('.timeline-panel:not([hidden])');
        if (!timeline) { requestAnimationFrame(check); return; }
        const map = document.querySelector('.hud-panel--map')!;
        resolve(timeline.getBoundingClientRect().top - map.getBoundingClientRect().bottom);
      }
      requestAnimationFrame(check);
    }));
    await page.getByTestId('replay-load-prior-row').first().click();
    expect(await firstFrame).toBeGreaterThanOrEqual(6);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('timeline-range')).toBeHidden();
    expect(await map.boundingBox()).toEqual(normal);
  });
}
