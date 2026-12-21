// The command deck is never clipped, and a card's tooltip leaves with the
// cursor. Play-test findings F5 and F6 (2026-09-02), gated as classes.
//
// F5, as the play test found it at 800x600: the bar wrapped, the whole BUILD
// group landed at y 675-743 below the panel's 588px bottom edge (max-height
// 208px, overflow-y hidden) and no wheel could reach it — the panel and its
// scroll regions took no pointer events. The stat rows ran past the 104px
// summary box the same way. The cards were reachable in the suite ONLY because
// Playwright's locator.click() scrolls hidden overflow, which is why every
// existing test passed over it. DE never clips the command card.
//
// F6: clicking a card focused it, the focus owned the tooltip, and "Place a
// House foundation…" stayed over the bar while the pointer was already out on
// the map — still showing after a twelve-step sweep across the canvas.
//
// The gate covers the CLASS: every viewport regime the bar has (wrapped below
// 1120px, unwrapped above), every selection the boot scenario can make (a
// villager with a build palette, a military unit with stance and formation, a
// Town Centre with train and research), and BOTH build pages — measured
// against the panel's VISIBLE box, because a layout box keeps its size after
// the panel has clipped it. It also asserts the panel does not scroll at all,
// which covers the parts of the bar this file does not name.

import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

const VIEWPORTS = [
  { width: 800, height: 600 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

// Everything inside the bar that a player is meant to be able to see or press.
const MUST_BE_IN_VIEW = [
  '[data-command-group]',
  '[data-command]',
  '[data-selection-detail]',
  '[data-selection-member]',
  '[data-selection-group]',
  '.hud-command-group__heading',
  '.hud-build-pages',
  'button[data-build-page]',
  '.hud-selection-summary',
  '.hud-selection-details',
  '.hud-command-deck',
  '.hud-build-menu',
  '.hud-command-list',
];

async function measurePanel(page: Page, mode: 'all' | 'below' = 'all') {
  return page.evaluate(({ selectors, only }) => {
    const panel = document.querySelector<HTMLElement>('[data-hud="selection-panel"]')!;
    const p = panel.getBoundingClientRect();
    const describe = (r: DOMRect) => `x ${Math.round(r.left)}..${Math.round(r.right)}, y ${Math.round(r.top)}..${Math.round(r.bottom)}`;
    const overflowing: string[] = [];
    for (const selector of selectors) {
      for (const element of panel.querySelectorAll(selector)) {
        const r = element.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const leavesBox = only === 'below'
          ? r.bottom > p.bottom + 1 || r.right > p.right + 1 || r.left < p.left - 1
          : r.bottom > p.bottom + 1 || r.top < p.top - 1 || r.right > p.right + 1 || r.left < p.left - 1;
        if (leavesBox) {
          const what = element.getAttribute('data-command') ?? element.getAttribute('data-build-page')
            ?? element.getAttribute('data-command-group') ?? element.getAttribute('data-selection-detail')
            ?? String(element.className);
          overflowing.push(`${what} at ${describe(r)} vs panel ${describe(p)}`);
        }
      }
    }
    return {
      overflowing,
      scroll: { height: panel.scrollHeight, client: panel.clientHeight, width: panel.scrollWidth, clientWidth: panel.clientWidth },
    };
  }, { selectors: MUST_BE_IN_VIEW, only: mode });
}

async function expectNothingClipped(page: Page, context: string): Promise<void> {
  const { overflowing, scroll } = await measurePanel(page);
  expect(overflowing, `${context}: nothing in the command bar may sit outside the panel`).toEqual([]);
  expect(scroll.height, `${context}: the bar holds its content without scrolling (content ${scroll.height}px, box ${scroll.client}px)`)
    .toBeLessThanOrEqual(scroll.client + 1);
  // Sideways too: a bar wider than its box hides its right-hand groups behind
  // a scroll the panel's own `pointer-events: none` makes unreachable (2px slack for fit-content).
  expect(scroll.width, `${context}: the bar holds its content without scrolling sideways (content ${scroll.width}px, box ${scroll.clientWidth}px)`)
    .toBeLessThanOrEqual(scroll.clientWidth + 2);
}

for (const [seed, building, count] of [
  ['castle-upgrades-fixture', 'blacksmith', 10],
  ['imperial-castle-fixture', 'castle', 6],
  ['imperial-blacksmith-fixture', 'blacksmith', 15],
  ['trade-route-fixture', 'market', 2],
] as const) {
  test(`${seed} shows all ${building} controls at both layout minima`, async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, seed);
    expect(await game.selectOwnedBuildingDirect(page, 1, building)).toBe(true);
    await expect(page.locator('[data-command^="research-"]')).toHaveCount(count);
    for (const width of [640, 1121]) {
      await page.setViewportSize({ width, height: width === 640 ? 560 : 700 });
      await expectNothingClipped(page, `${building} at ${width}px`);
      if (building === 'castle' && width === 640) {
        const deck = page.locator('.hud-command-deck');
        const before = await deck.boundingBox();
        expect(await page.evaluate(() => window.__AOE2_TEST__!.issueContextCommand(10, 12))).toBe(true);
        await expect(page.locator('[data-rally-point]')).toBeVisible();
        await expectNothingClipped(page, 'castle with a gather point');
        expect(await deck.boundingBox(), 'setting a gather point must keep training buttons still').toEqual(before);
      }
    }
  });
}

// The fixture cards below boot their own scenario, so the describe's boot of
// the default map was a second boot for each of them (work 123: 2.2 s of a
// 10 s card test on CI); the hook leaves those tests to their own boot.
const CARDS = [
  { seed: 'castle-upgrades-fixture', building: 'blacksmith' },
  { seed: 'castle-upgrades-fixture', building: 'town-center' },
  { seed: 'trade-route-fixture', building: 'market' },
  { seed: 'imperial-castle-fixture', building: 'castle' },
  { seed: 'monastery-fixture', building: 'monastery' },
];
const cardTitle = (card: { seed: string; building: string }): string => `fits or scrolls a ${card.building}'s whole card (${card.seed})`;
const BOOTS_ITS_OWN_FIXTURE = new Set(CARDS.map(cardTitle));

// The Imperial showcase has a completed Wonder, leaving eleven economy
// commands. Both pages occupy three rows. A Dark Age villager only
// exercises the short version of this card.
const IMPERIAL_SIZES = [
  ...VIEWPORTS,
  { width: 640, height: 560 },
  { width: 701, height: 600 },
  { width: 768, height: 640 },
  { width: 1121, height: 700 },
];
async function checkImperialDeck(page: Page, width: number): Promise<void> {
  const group = page.locator('[data-command-group="build"]');
  const tabs = group.locator('.hud-build-pages');
  const first = await tabs.boundingBox();
  expect(first).not.toBeNull();
  const readPage = async (end: string) => page.evaluate((cmd) => {
    const g = document.querySelector('[data-command-group="build"]')!;
    const t = g.querySelector('.hud-build-pages')!.getBoundingClientRect();
    const btns = [...g.querySelectorAll('.hud-build-card')];
    const last = btns.at(-1)?.getBoundingClientRect();
    const endEl = g.querySelector(`[data-command="build-${cmd}"]`)?.getBoundingClientRect();
    return {
      endVisible: !!endEl && endEl.width > 0 && endEl.height > 0,
      count: btns.length,
      tabs: { x: t.x, y: t.y, width: t.width, height: t.height },
      last: last ? {
        width: last.width, height: last.height,
        inView: last.left >= 0 && last.top >= 0 && last.right <= innerWidth && last.bottom <= innerHeight,
      } : null,
    };
  }, end);
  const clickCenter = async (selector: string) => {
    const box = await group.locator(selector).boundingBox();
    expect(box, `${selector} is drawn`).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  };
  for (const [tab, end] of [['economic', 'town-center'], ['military', 'castle']] as const) {
    if (tab === 'military') await clickCenter('button[data-build-page="military"]');
    const info = await readPage(end);
    expect(info.endVisible, `Imperial ${tab}: build-${end} visible`).toBe(true);
    expect(info.count, 'all Imperial ' + tab + ' cards').toBe(tab === 'economic' ? 12 : 11);
    await expectNothingClipped(page, `Imperial ${tab} page`);
    expect(info.tabs).toEqual(first);
    expect(info.last?.inView, `Imperial ${tab}: last button in viewport`).toBe(true);
    if (width >= 1121) expect(info.last).toMatchObject({ width: 44, height: 44 });
  }
  await clickCenter('button[data-build-page="economic"]');
  await clickCenter('[data-command="build-house"]');
  await expect(group.locator('[data-placement-status]')).toBeVisible();
  await expectNothingClipped(page, 'Imperial placement');
  expect(await tabs.boundingBox()).toEqual(first);
}

for (const width of [640, 701, 800, 1120, 1121]) {
  test(`Imperial group at ${width}px fits the full build palette alongside two to sixty villagers`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 560 : 600 });
    await game.waitForPausedBootWithSeed(page, 'builder-cap-fixture');
    const members = page.locator('[data-selection-member]');
    let origin: number[] | undefined;
    for (const [across, down] of [[2, 1], [6, 5], [8, 8]]) {
      const count = Math.min(60, across * down);
      expect(await page.evaluate(([w, h]) => window.__AOE2_TEST__!
        .selectUnitsInBox(20, 20, 19 + w, 19 + h), [across, down])).toBe(true);
      await expect(members).toHaveCount(count);
      const here = await page.locator('.hud-build-pages').evaluate(tabs => {
        const rect = tabs.getBoundingClientRect();
        return [rect.x, rect.y];
      });
      origin ??= here;
      expect(here, 'the build tabs stay still as the group changes').toEqual(origin);
      await checkImperialDeck(page, width);
      expect(await members.evaluateAll(icons => icons.every(icon => {
        const box = icon.getBoundingClientRect();
        const centre = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return box.width >= 18 && icon.contains(centre);
      })), 'the centre of each portrait selects that villager').toBe(true);
      await page.keyboard.press('Escape');
    }
  });
}

for (const size of IMPERIAL_SIZES) {
  test(`Imperial villager at ${size.width}x${size.height} fits the third row without moving the page tabs`, async ({ page }) => {
    await page.setViewportSize(size);
    // builder-cap-fixture starts in Imperial Age with villagers ready (all 12
    // economic and 11 military build buttons), avoiding 26-building SwiftShader overhead.
    await game.waitForPausedBootWithSeed(page, 'builder-cap-fixture');
    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await checkImperialDeck(page, size.width);
  });
}

for (const viewport of VIEWPORTS) {
  test.describe(`command deck at ${viewport.width}x${viewport.height}`, () => {
    test.beforeEach(async ({ page }, testInfo) => {
      // Single 1920x1080 SwiftShader boot plus minimal deck interactions measured up to 21.1s on Azure eastus2 (CI run 49411453051).
      if (viewport.width >= 1920) testInfo.setTimeout(60_000);
      await page.setViewportSize(viewport);
      if (BOOTS_ITS_OWN_FIXTURE.has(testInfo.title)) return;
      await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
    });

    test('shows every command in the panel, on both build pages', async ({ page }) => {
      expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
      const buildCards = page.locator('[data-command-group="build"] [data-command^="build-"]');
      await expect(buildCards.first()).toBeAttached();
      await expectNothingClipped(page, 'a villager, Economic page');

      // DE's two pages, and only one of them on screen at a time.
      const group = page.locator('[data-command-group="build"]');
      await expect(group).toHaveAttribute('data-build-page', 'economic');
      await expect(page.locator('[data-command="build-house"]')).toBeVisible();
      await expect(page.locator('[data-command="build-barracks"]')).toHaveCount(0);

      await page.locator('button[data-build-page="military"]').click();
      await expect(group).toHaveAttribute('data-build-page', 'military');
      await expect(page.locator('[data-command="build-barracks"]')).toBeVisible();
      await expect(page.locator('[data-command="build-house"]')).toHaveCount(0);
      await expectNothingClipped(page, 'a villager, Military page');

      // Switching pages must not move the palette or the toggle that switched
      // it: a control that moves under the cursor is the defect the placement
      // pill was moved into the heading to avoid.
      const menuOnMilitary = await page.locator('.hud-build-menu').boundingBox();
      const tabsOnMilitary = await page.locator('.hud-build-pages').boundingBox();
      await page.locator('button[data-build-page="economic"]').click();
      await expect(group).toHaveAttribute('data-build-page', 'economic');
      expect(await page.locator('.hud-build-menu').boundingBox())
        .toEqual(menuOnMilitary);
      expect(await page.locator('.hud-build-pages').boundingBox())
        .toEqual(tabsOnMilitary);

      // …and every card on a page is REACHABLE by a real click, not only by
      // Playwright scrolling hidden overflow into view.
      const cardCount = await buildCards.count();
      expect(cardCount).toBeGreaterThan(0);
      for (let index = 0; index < cardCount; index += 1) {
        await expect(buildCards.nth(index)).toBeInViewport({ ratio: 1 });
      }
    });

    test('keeps the build page toggle live and still where it was during placement', async ({
      page,
    }) => {
      expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
      const group = page.locator('[data-command-group="build"]');
      await expect(group).toBeAttached();
      const tabsBefore = await page.locator('.hud-build-pages').boundingBox();

      await page.locator('[data-command="build-house"]').click();
      await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');

      // The toggle leads the heading row, so the title and count stepping
      // aside for the placement pill cannot move it.
      expect(
        await page.locator('.hud-build-pages').boundingBox(),
        'the page toggle does not move when placement starts',
      ).toEqual(tabsBefore);

      // …and it is not a dead control while placing: every build click enters
      // placement, so a toggle placement always outranked would be dead in the
      // commonest state, and it recorded the press anyway — the palette then
      // flipped pages the moment placement was cancelled.
      await page.locator('button[data-build-page="military"]').click();
      await expect(group).toHaveAttribute('data-build-page', 'military');
      await expect(page.locator('[data-command="build-barracks"]')).toBeVisible();
      await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');
      await expectNothingClipped(page, 'a villager placing, Military page');
    });

    test('shows a military unit\'s stance and formation tiles in the panel', async ({ page }) => {
      expect(await game.selectOwnedUnitDirect(page, 1, 'scout')).toBe(true);
      await expect(page.locator('[data-command-group="stance"]')).toBeAttached();
      await expect(page.locator('[data-command-group="formation"]')).toBeAttached();
      await expectNothingClipped(page, 'a scout');

      // Icon tiles: no visible text, but a name and a tooltip for every one.
      const tiles = page.locator(
        '[data-command-group="stance"] [data-command], [data-command-group="formation"] [data-command]',
      );
      const count = await tiles.count();
      expect(count).toBe(8);
      for (let index = 0; index < count; index += 1) {
        const tile = tiles.nth(index);
        await expect(tile).toBeInViewport({ ratio: 1 });
        await expect(tile).toHaveAttribute('aria-label', /\w/);
        await expect(tile).toHaveAttribute('data-tooltip', /\w/);
        await expect(tile.locator('svg')).toHaveCount(1);
      }
    });

    test('shows a Town Centre\'s whole card in the panel', async ({ page }) => {
      expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
      await expect(page.locator('[data-command-group="train"]')).toBeAttached();
      await expectNothingClipped(page, 'a Town Centre');
    });

    // The selections the boot scenario cannot make are where the bar is most
    // likely to run out of room, and they are exactly what the register's
    // prediction names. Two properties hold for ALL of them: the bar never
    // runs off SIDEWAYS (there is no horizontal scroll below 1120px at all, so
    // sideways overflow is unreachable by any means), and anything the bar
    // cannot show is reachable by scrolling it with a wheel.
    for (const card of CARDS) {
      test(cardTitle(card), async ({ page }) => {
        await game.waitForPausedBootWithSeed(page, card.seed);
        const selected = await page.evaluate((buildingType) => {
          const api = window.__AOE2_TEST__!;
          const building = api.getEconomyState().buildings.find(
            (candidate) => candidate.owner === 1
              && candidate.buildingType === buildingType && candidate.isComplete,
          );
          return building ? api.selectEntityAtCell(building.x, building.y) : false;
        }, card.building);
        expect(selected, `${card.seed} gives player 1 a ${card.building}`).toBe(true);
        await expect(page.locator('[data-command-group]').first()).toBeAttached();

        const { scroll } = await measurePanel(page);
        expect(
          scroll.width,
          `${card.building}: the bar never runs off sideways `
            + `(content ${scroll.width}px, box ${scroll.clientWidth}px)`,
        ).toBeLessThanOrEqual(scroll.clientWidth + 2);

        if (scroll.height <= scroll.client + 1) {
          await expectNothingClipped(page, `a ${card.building}`);
          return;
        }
        // Taller than the bar: then a wheel over the deck has to reach it, and
        // the whole card has to come into view by the end of the scroll. The
        // version this gate replaces could not be scrolled at all — the panel
        // and its regions took no pointer events.
        // Wheel over the part of the deck that is actually ON the panel: the
        // deck's own centre can be below the panel's bottom edge on a tall
        // card, and a wheel there lands on the map instead.
        const wheelAt = await page.evaluate(() => {
          const panel = document.querySelector('[data-hud="selection-panel"]')!.getBoundingClientRect();
          const deck = document.querySelector('[data-command-deck]')?.getBoundingClientRect();
          if (!deck) return null;
          const top = Math.max(panel.top, deck.top);
          const bottom = Math.min(panel.bottom, deck.bottom);
          return { x: deck.left + deck.width / 2, y: (top + bottom) / 2 };
        });
        expect(wheelAt, 'the card has a command deck on the panel').not.toBeNull();
        await page.mouse.move(wheelAt!.x, wheelAt!.y);
        for (let step = 0; step < 12; step += 1) {
          await page.mouse.wheel(0, 120);
        }
        // Poll rather than sample once 150ms later: the BROWSER applies these
        // wheels, so a fixed window asks how fast the host is. A panel that
        // genuinely refuses the wheel — the defect this gate replaced, where
        // the panel took no pointer events at all — still reports scrollTop 0
        // when the poll runs out, and the assertions below still name it.
        const readScroll = async (): Promise<{ top: number; atEnd: boolean }> => page.evaluate(() => {
          const panel = document.querySelector<HTMLElement>('[data-hud="selection-panel"]')!;
          return {
            top: panel.scrollTop,
            atEnd: panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2,
          };
        });
        await expect.poll(async () => (await readScroll()).atEnd, {
          message: `${card.building}: a wheel over the deck never reached the end of the card`,
          timeout: 5_000,
        }).toBe(true);
        const scrolledTo = await readScroll();
        expect(
          scrolledTo.top,
          `${card.building}: a wheel over the deck scrolls the bar `
            + `(content ${scroll.height}px in a ${scroll.client}px box)`,
        ).toBeGreaterThan(0);
        expect(scrolledTo.atEnd, `${card.building}: the wheel reaches the end of the card`)
          .toBe(true);
        const { overflowing: stillBelow } = await measurePanel(page, 'below');
        expect(stillBelow, `${card.building}: nothing is left under the bar's bottom edge at full scroll`).toEqual([]);
      });
    }

    // Every "go to X" affordance — the H key, the idle bell, a minimap click —
    // puts what it found in the MIDDLE of the canvas. A bar tall enough to
    // reach that point swallows the thing the player just asked to see, which
    // is how a Dock's transport ship and the opening play test's Town Centre
    // both ended up behind it.
    test('leaves the centre of the canvas clear, whatever is selected', async ({ page }) => {
      for (const target of ['villager', 'scout'] as const) {
        expect(await game.selectOwnedUnitDirect(page, 1, target)).toBe(true);
        await expect(page.locator('[data-command-group]').first()).toBeAttached();
        const covered = await page.evaluate(() => {
          const canvas = document.querySelector('canvas.voxel-world-canvas')!.getBoundingClientRect();
          const panel = document.querySelector('[data-hud="selection-panel"]')!.getBoundingClientRect();
          const centre = { x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 };
          return {
            centre: { x: Math.round(centre.x), y: Math.round(centre.y) },
            panelTop: Math.round(panel.top),
            hits: centre.x >= panel.left && centre.x <= panel.right
              && centre.y >= panel.top && centre.y <= panel.bottom,
          };
        });
        expect(
          covered.hits,
          `${target}: the bar (top ${covered.panelTop}) covers the canvas centre `
            + `(${covered.centre.x}, ${covered.centre.y})`,
        ).toBe(false);
      }
    });

    // F6: the tooltip belongs to the cursor, not to the focus a click left.
    test('drops a clicked card\'s tooltip once the pointer is on the map', async ({ page }) => {
      expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
      const card = page.locator('[data-command="build-house"]');
      await expect(card).toBeAttached();

      const cardBox = await card.boundingBox();
      expect(cardBox, 'build-house card is drawn').not.toBeNull();
      await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
      const tooltip = page.locator('[data-hud="tooltip"]');
      await expect(tooltip).toHaveAttribute('data-hud-tooltip-active', 'true');

      await page.mouse.click(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
      await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');

      // Sweep across the canvas width, as the play test did.
      for (let step = 0; step < 4; step += 1) {
        await page.mouse.move(
          60 + step * ((viewport.width - 120) / 3),
          60 + (step % 3) * 40,
        );
      }
      await expect(
        tooltip,
        'the tooltip follows the cursor off the card, as DE\'s does',
      ).toHaveAttribute('data-hud-tooltip-active', 'false');
      await expect(tooltip).toHaveText('');

      // The card still holds focus, so the keyboard can act on it again.
      expect(await page.evaluate(() => document.activeElement?.getAttribute('data-command')))
        .toBe('build-house');

      // A camera key must not hand the tooltip back. The first version of this
      // rule released the suppression on ANY keystroke, and the panel's own
      // re-render then re-focused the card — one ArrowUp put "Place a House
      // foundation…" back over the world with the cursor 500px away.
      await page.keyboard.press('ArrowUp');
      await game.waitForRenderedFrames(page, 2);
      await expect(
        tooltip,
        'a camera key does not bring a clicked card\'s tooltip back',
      ).toHaveAttribute('data-hud-tooltip-active', 'false');

      // Tab-ing to a control still shows that control's tooltip.
      await page.keyboard.press('Tab');
      await expect
        .poll(() => tooltip.getAttribute('data-hud-tooltip-active'),
          { message: 'a keyboard focus still owns a tooltip' })
        .toBe('true');
    });
  });
}
