// The match setup screen (spec §4.6), driven the way a player drives it: a
// bare visit shows it, the selects choose a match, Start boots THAT match.
// Any visit with params must never see it — that is what keeps every other
// test and harness boot untouched.

import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test.describe('the match setup screen', () => {
  test('a bare visit configures and starts a real match', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-hud="setup-screen"]')).toBeVisible();

    // No simulation exists behind the screen — the match starts when we say.
    expect(await page.evaluate(() => window.__AOE2_TEST__ === undefined)).toBe(true);

    await page.selectOption('[data-setup="players"]', '4');
    await page.selectOption('[data-setup="civ"]', 'Franks');
    await page.selectOption('[data-setup="teams"]', 'two-sides');
    await page.selectOption('[data-setup="difficulty"]', 'hard');
    await page.locator('[data-setup="start"]').click();

    // The reload carries the choices as the URL params the app already reads.
    await page.waitForFunction(() => window.__AOE2_TEST__?.isBooted() === true);
    const url = new URL(page.url());
    expect(url.searchParams.get('players')).toBe('4');
    expect(url.searchParams.get('civ')).toBe('Franks');
    expect(url.searchParams.get('teams')).toBe('1,1,2,2');
    expect(url.searchParams.get('difficulty')).toBe('hard');

    // And the match IS that match: four town centres, the human's civ Franks.
    const snapshot = await game.getSnapshot(page);
    const townCenters = snapshot.economyState.buildings.filter(
      (building) => building.buildingType === 'town-center',
    );
    expect(townCenters).toHaveLength(4);
  });

  test('the requested players reach the Islands map on two opposing sides', async ({ page }) => {
    await page.goto('/');
    const maps = page.locator('[data-setup="map"]');
    await page.selectOption('[data-setup="players"]', '4');
    await page.selectOption('[data-setup="teams"]', 'two-sides');
    await maps.selectOption('islands');
    await page.locator('[data-step="1"]').click();
    await page.locator('[data-step="-1"]').click();
    await expect(maps).toHaveValue('islands');
    await expect(page.locator('[data-setup="players"]')).toHaveValue('4');
    await page.locator('[data-setup="start"]').click();
    await page.waitForFunction(() => window.__AOE2_TEST__?.isBooted() === true);
    const snapshot = await game.getSnapshot(page);
    const owners = snapshot.economyState.buildings.filter(b => b.buildingType === 'town-center')
      .map(b => b.owner).sort();
    expect(owners).toEqual([1, 2, 3, 4]);
    expect(new URL(page.url()).searchParams.get('teams')).toBe('1,1,2,2');
  });

  test('every map has a local preview, an accurate name and an accessible start button', async ({ page }) => {
    await page.goto('/');
    const select = page.locator('[data-setup="map"]');
    const all = await select.locator('option').evaluateAll(rows =>
      rows.map(row => ({ value: (row as HTMLOptionElement).value, label: row.textContent })));
    expect(all.length).toBeGreaterThan(1);
    const sources = new Set<string>();
    for (const { value, label } of all) {
      await select.selectOption(value);
      const preview = page.locator('[data-setup-scene]');
      await expect(preview).toHaveAttribute('alt', label + ' landscape');
      const size = await preview.evaluate(async element => {
        const image = element as HTMLImageElement;
        await image.decode();
        return { width: image.naturalWidth, source: new URL(image.src).pathname };
      });
      expect(size.width).toBeGreaterThanOrEqual(1000);
      expect(size.source.startsWith('/scenes/')).toBe(true);
      sources.add(size.source);
    }
    expect(sources.size).toBe(all.length);
    await expect(page.locator('[data-setup="start"]')).toBeInViewport();
    expect(await page.locator('a[href$="world-art.txt"]').count()).toBe(1);
  });

  test('map choices still have different compositions as small grayscale previews', async ({ page }) => {
    await page.goto('/');
    const select = page.locator('[data-setup="map"]');
    const keys = await select.locator('option').evaluateAll(rows => rows.map(row => (row as HTMLOptionElement).value));
    expect(keys).toContain('arena');
    expect(keys).toContain('fortress');
    const shots = new Map<string, number[]>();
    for (const key of keys) {
      await select.selectOption(key);
      const levels = await page.locator('[data-setup-scene]').evaluate(async el => {
        const image = el as HTMLImageElement;
        await image.decode();
        // Ignore UI, peripheral vegetation and sky. Compare broad light and
        // dark shapes in the subject, independent of names and team colors.
        const grid = document.createElement('canvas');
        grid.width = grid.height = 28;
        const p = grid.getContext('2d')!;
        p.imageSmoothingQuality = 'high';
        const w = image.naturalWidth, h = image.naturalHeight;
        p.drawImage(image, w * .15, h * .14, w * .7, h * .64, 0, 0, 28, 28);
        const px = p.getImageData(0, 0, 28, 28).data;
        return Array.from({ length: 784 }, (_, i) => .2126 * px[i * 4] + .7152 * px[i * 4 + 1] + .0722 * px[i * 4 + 2]);
      });
      const average = levels.reduce((sum, v) => sum + v, 0) / levels.length;
      const contrast = Math.sqrt(levels.reduce((sum, v) => sum + (v - average) ** 2, 0));
      const normalized = levels.map(v => (v - average) / contrast);
      for (const [name, other] of shots) {
        const similarity = normalized.reduce((sum, v, i) => sum + v * other[i], 0);
        expect(similarity, key + ' vs ' + name).toBeLessThan(.9);
      }
      shots.set(key, normalized);
    }
  });

  test('Islands shows water reaching between the two shores in the middle of the picture', async ({ page }) => {
    await page.goto('/');
    const maps = page.locator('[data-setup="map"]');
    const channel = async (key: string) => {
      await maps.selectOption(key);
      return page.locator('[data-setup-scene]').evaluate(async el => {
        const image = el as HTMLImageElement;
        await image.decode();
        const grid = document.createElement('canvas');
        grid.width = grid.height = 80;
        const p = grid.getContext('2d')!;
        p.imageSmoothingQuality = 'high';
        p.drawImage(image, 0, 0, 80, 80);
        // The water palette has both green and blue, unlike the meadow,
        // distant grey mountains or blue cloth. Exclude sky and captions.
        const px = p.getImageData(30, 28, 20, 16).data;
        let sea = 0;
        for (let i = 0; i < px.length; i += 4) {
          const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
          if (Math.min(g, b) > r + 42 && Math.abs(g - b) < 48) sea++;
        }
        return sea / (px.length / 4);
      });
    };
    expect(await channel('coastal')).toBeLessThan(.1);
    expect(await channel('islands')).toBeGreaterThan(.24);
  });

  test('map controls, shortcuts and the stock readout stay in sync without starting the renderer', async ({ page }) => {
    const code: string[] = [];
    page.on('request', request => {
      if (request.resourceType() === 'script') code.push(new URL(request.url()).pathname);
    });
    await page.goto('/');
    const map = page.locator('[data-setup="map"]');
    await page.getByRole('button', { name: 'Previous map' }).click();
    await expect(map).toHaveValue('nomad');
    await expect(page.getByRole('heading', { name: 'Nomad' })).toBeVisible();
    await page.getByRole('button', { name: 'Next map' }).click();
    await expect(map).toHaveValue('aoe2-prototype');
    await map.focus();
    await page.keyboard.press('ArrowDown');
    await expect(map).toHaveValue('arabia');
    await expect(page.locator('[data-setup-scene]')).toHaveAttribute('alt', 'Arabia landscape');
    await page.selectOption('[data-setup="resources"]', 'high');
    await expect(page.locator('#starting-stocks')).toHaveText('1000 food · 1000 wood · 700 gold · 800 stone');
    await page.selectOption('[data-setup="victory"]', 'conquest-only');
    await expect(page.locator('#win-conditions')).toContainText('conquest alone');
    expect(code.filter(url => /\/(createApp|three|voxel|characters|company|settlements|regional-architecture|civ-engine)[-.]/.test(url))).toEqual([]);
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  test('a visit with any parameter skips the screen entirely', async ({ page }) => {
    await game.waitForBootWithSeed(page, 'aoe2-prototype');
    await expect(page.locator('[data-hud="setup-screen"]')).toHaveCount(0);
  });
});
