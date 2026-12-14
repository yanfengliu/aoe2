// The bottom command bar keeps ONE height, whatever is selected.
//
// Owner report (2026-09-05): "the info panel at the bottom should not have
// different heights for different units. This is visually confusing when
// switching between units." The bar was as tall as whatever the selection
// rendered and it is bottom-anchored, so its TOP edge moved with every click.
// Measured by this spec on the unfixed tree (2026-09-05, tmp/hud-height-red.txt):
// at 1280x720, 72px with nothing selected, 114.2px with a tree, 144.4px with a
// sheep, 154px with every villager, 185.6px with a villager or a House
// foundation, 212.6px with the scout, 242.8px with the Town Centre — its name
// wraps to two lines beside its portrait and its seven stat chips take four
// rows; at 800x600, 65px / 82px / 186.6px (Town Centre) / 196px (scout) /
// 226.6px (villager) / 232px (every villager). The 2026-09-02 register entry
// under hud-floating-controls.spec.ts predicted this fix: "the cure is a bar
// whose height does not depend on the selection". AoE2's bar is a
// fixed-height band; what varies lives inside it. The fix is one token,
// `--hud-selection-bar-height` (246px unwrapped, 236px wrapped: the tallest
// boot-scenario card plus 2px), applied as the panel's `height`.
//
// BOUND — what this gate proves and no more. On `aoe2-prototype`, paused at
// boot, at 800x600 and 1024x768 (the wrapped regime, tiles 34px) and 1280x720
// and 1920x1080 (unwrapped, 44px), the panel's height and top edge are the
// same across exactly these states, in this order: nothing selected; a
// villager on the Economic build page, on the Military page, and placing a
// House; the Scout Cavalry; the Town Centre, empty and with one villager
// queued; a House foundation; a sheep; a tree; a berry bush; a gold mine; a
// stone mine; every villager; a box selection of every owned unit and sheep;
// nothing again. Each state is also held INSIDE the band without a vertical
// scroll, so a band kept fixed by clipping a card is red here and not only in
// command-deck-fits.spec.ts. Until work 148 M1 the queued Town Centre was the
// one exception, at 800x600: 261px of content, its queue a line of 76px an
// entry; DE's queue is a row of icons, the card is 234px, and the spec's
// stale-exception check asked for the exception to go. Nothing here covers
// other fixtures (a Castle's or a Market's card exceeds the band and scrolls
// inside it, which command-deck-fits.spec.ts holds), a deeper queue (its
// icons wrap; de-production-queue.spec.ts holds four items), widths between the four, a
// window shorter than the band needs (the viewport ceilings then clamp every
// selection alike), or the replay timeline's reserve. Every state asserts
// that its selection took effect before measuring, so a selection that
// silently failed cannot pass as "the same height as before". Since work 123
// (2026-10-12, split again 2026-10-13) each viewport is four tests — the
// villager and the scout; the Town Centre and a House foundation; a sheep, a
// tree and a berry bush; the mines and the groups — each starting from its own
// "nothing selected" at boot and ending on nothing selected again. Every group
// boots the same scenario, but no check compares one group's "nothing
// selected" with another's. Where two states followed each other in the one
// sequence before work 123 and now sit in different groups, the later group
// selects the earlier state first, unmeasured, so the Town Centre is still
// entered from the scout and the gold mine from the berry bush; the sheep is
// no longer entered from the House foundation.

import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

const VIEWPORTS = [
  { width: 800, height: 600 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

// The bar's height and top edge may differ by no more than this between two
// selections: sub-pixel rounding of a fit-content panel, never a layout row.
const SAME_PX = 0.5;

interface PanelMetrics {
  state: string;
  name: string;
  top: number;
  height: number;
  scrollHeight: number;
  clientHeight: number;
  /** Set on the one state the band is allowed not to hold (see BOUND). */
  scrollsInsideTheBand?: string;
}

async function measurePanel(
  page: Page,
  state: string,
  scrollsInsideTheBand?: string,
): Promise<PanelMetrics> {
  // Every caller already waited for the HUD DOM to reflect the new selection;
  // getBoundingClientRect forces synchronous layout on that updated DOM without waiting on a full WebGL frame.
  const metrics = await page.evaluate((label) => {
    const panel = document.querySelector<HTMLElement>('[data-hud="selection-panel"]');
    if (!panel) throw new Error('Expected [data-hud="selection-panel"] in the HUD; it is not in the DOM.');
    const rect = panel.getBoundingClientRect();
    return {
      state: label,
      name: document.querySelector('[data-selection-name]')?.textContent?.trim() ?? '',
      top: rect.top,
      height: rect.height,
      scrollHeight: panel.scrollHeight,
      clientHeight: panel.clientHeight,
    };
  }, state);
  return scrollsInsideTheBand ? { ...metrics, scrollsInsideTheBand } : metrics;
}

function describe(metrics: PanelMetrics): string {
  const n = (value: number) => Math.round(value * 10) / 10;
  return `${metrics.state} ("${metrics.name}"): top ${n(metrics.top)}, height ${n(metrics.height)}, `
    + `content ${metrics.scrollHeight}px in a ${metrics.clientHeight}px box`;
}

async function selectResource(page: Page, resourceType: string, name: string): Promise<void> {
  const cells = await game.getOwnedResourceCells(page, 1, resourceType);
  expect(cells.length, `the boot scenario gives player 1 a ${resourceType} to select`)
    .toBeGreaterThan(0);
  expect(await page.evaluate(
    ({ x, y }) => window.__AOE2_TEST__!.selectEntityAtCell(x, y),
    cells[0]!,
  )).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText(name);
}

async function clearSelection(page: Page): Promise<void> {
  await page.evaluate(() => window.__AOE2_TEST__!.clearSelection());
  await expect(page.locator('[data-selection-name]')).toHaveText('No selection');
}

async function selectVillager(page: Page): Promise<void> {
  expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
  await expect(page.locator('[data-command-group="build"]')).toHaveAttribute('data-build-page', 'economic');
}

async function selectTownCentre(page: Page): Promise<void> {
  expect(await game.selectOwnedBuildingDirect(page, 1, 'town-center')).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
  await expect(page.locator('[data-command-group="train"]')).toBeAttached();
}

/** The villager states (Economic page, Military page, placing a House), measured
 *  in turn from boot against their own "nothing selected". */
async function measureVillager(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string): Promise<void> => {
    states.push(await measurePanel(page, state));
  };

  await clearSelection(page);
  await record('nothing selected');

  await selectVillager(page);
  await record('a villager, Economic page');

  await page.locator('button[data-build-page="military"]').click();
  await expect(page.locator('[data-command-group="build"]')).toHaveAttribute('data-build-page', 'military');
  await record('a villager, Military page');

  await page.locator('button[data-build-page="economic"]').click();
  await expect(page.locator('[data-command-group="build"]')).toHaveAttribute('data-build-page', 'economic');
  await page.locator('[data-command="build-house"]').click();
  await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');
  await record('a villager placing a House');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** The Scout Cavalry state, measured from boot against its own "nothing selected". */
async function measureScout(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string): Promise<void> => {
    states.push(await measurePanel(page, state));
  };

  await clearSelection(page);
  await record('nothing selected');

  expect(await game.selectOwnedUnitDirect(page, 1, 'scout')).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText('Scout Cavalry');
  await expect(page.locator('[data-command-group="formation"]')).toBeAttached();
  await record('the Scout Cavalry');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** The Town Centre, empty and with a villager queued, from a fresh boot against
 *  its own "nothing selected". */
async function measureTownCentre(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string, scrollsInsideTheBand?: string): Promise<void> => {
    states.push(await measurePanel(page, state, scrollsInsideTheBand));
  };

  await clearSelection(page);
  await record('nothing selected');

  // Unmeasured: the Town Centre is entered from the scout, as it was when the
  // states ran in one sequence.
  expect(await game.selectOwnedUnitDirect(page, 1, 'scout')).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText('Scout Cavalry');

  await selectTownCentre(page);
  await record('the Town Centre');

  await page.locator('[data-command="train-villager"]').click();
  // `queue.train` is a command the sim handles at the start of its NEXT step,
  // so a paused match shows no queue entry until one tick runs.
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1); });
  await expect(page.locator('[data-selection-queue-item="0"]')).toHaveAttribute('data-queue-entry', 'villager');
  // Held like the others at every width since work 148 M1: DE's queue is a
  // row of icons, and the 800x600 card that scrolled (261px) is 234px.
  await record('the Town Centre with a villager queued');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** A House foundation placed through the real placement pair, from a fresh boot
 *  against its own "nothing selected". */
async function measureHouseFoundation(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string): Promise<void> => {
    states.push(await measurePanel(page, state));
  };

  await clearSelection(page);
  await record('nothing selected');

  await selectVillager(page);
  await page.locator('[data-command="build-house"]').click();
  await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');
  const anchor = await game.findValidPlacementNearTownCenter(page, 'house');
  expect(await page.evaluate(
    ({ x, y }) => window.__AOE2_TEST__!.confirmBuildingPlacement(x, y),
    anchor,
  )).toBe(true);
  // `building.placeConfirm` starts the construction at the sim's next step:
  // one tick, and the foundation exists to select.
  await page.evaluate(() => { window.__AOE2_TEST__!.stepTicks(1); });
  expect(await game.selectOwnedBuildingDirect(page, 1, 'house')).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText('House');
  await record('a House foundation');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** A sheep, a tree and a berry bush, from a fresh boot, against their own
 *  "nothing selected". */
async function measureSheepTreeAndBush(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string): Promise<void> => {
    states.push(await measurePanel(page, state));
  };

  await clearSelection(page);
  await record('nothing selected');

  await selectResource(page, 'sheep', 'Sheep');
  await record('a sheep');
  await selectResource(page, 'tree', 'Tree');
  await record('a tree');
  await selectResource(page, 'berry-bush', 'Berry Bush');
  await record('a berry bush');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** The two mines, every villager and a box of every owned unit and sheep, from
 *  a fresh boot, against their own "nothing selected". */
async function measureMinesAndGroups(page: Page): Promise<PanelMetrics[]> {
  const states: PanelMetrics[] = [];
  const record = async (state: string): Promise<void> => {
    states.push(await measurePanel(page, state));
  };

  await clearSelection(page);
  await record('nothing selected');

  // Unmeasured: the gold mine is entered from the berry bush, as it was when
  // the states ran in one sequence.
  await selectResource(page, 'berry-bush', 'Berry Bush');

  await selectResource(page, 'gold-mine', 'Gold Mine');
  await record('a gold mine');
  await selectResource(page, 'stone-mine', 'Stone Mine');
  await record('a stone mine');

  const map = await page.evaluate(() => window.__AOE2_TEST__!.getMapSize());
  expect(await page.evaluate(
    ({ width, height }) => window.__AOE2_TEST__!
      .selectOwnedUnitsByTypeInRect('villager', 0, 0, width - 1, height - 1),
    map,
  )).toBe(true);
  await expect(page.locator('[data-selection-name]')).toHaveText(/^\d+ Villagers Selected$/);
  await record('every villager');

  expect(await page.evaluate(
    ({ width, height }) => window.__AOE2_TEST__!.selectUnitsInBox(0, 0, width - 1, height - 1),
    map,
  )).toBe(true);
  // Villagers, the scout and the sheep together: a mixed selection with no
  // single type, drawn as the compact chip grid.
  await expect(page.locator('[data-selection-name]')).toHaveText(/^\d+ Units Selected$/);
  await record('every owned unit and sheep in one box');

  await clearSelection(page);
  await record('nothing selected again');

  return states;
}

/** A group of states measured in one test; a group may except a state at a
 *  viewport from the no-scroll rule, naming why (none does since work 148 M1). */
interface PanelGroup {
  name: string;
  minimum: number;
  measure: (page: Page, viewport: { width: number; height: number }) => Promise<PanelMetrics[]>;
  excepted: (viewport: { width: number }) => string[];
}

const GROUPS: PanelGroup[] = [
  {
    name: 'a villager',
    minimum: 5,
    measure: (page: Page) => measureVillager(page),
    excepted: () => [] as string[],
  },
  {
    name: 'the Scout Cavalry',
    minimum: 3,
    measure: (page: Page) => measureScout(page),
    excepted: () => [] as string[],
  },
  {
    name: 'the Town Centre',
    minimum: 4,
    measure: (page: Page) => measureTownCentre(page),
    excepted: () => [] as string[],
  },
  {
    name: 'a House foundation',
    minimum: 3,
    measure: (page: Page) => measureHouseFoundation(page),
    excepted: () => [] as string[],
  },
  {
    name: 'a sheep, a tree and a berry bush',
    minimum: 5,
    measure: (page: Page) => measureSheepTreeAndBush(page),
    excepted: () => [] as string[],
  },
  {
    name: 'mines and groups',
    minimum: 6,
    measure: (page: Page) => measureMinesAndGroups(page),
    excepted: () => [] as string[],
  },
];

for (const viewport of VIEWPORTS) {
  for (const group of GROUPS) {
    test(`the command bar keeps one height at ${viewport.width}x${viewport.height}: ${group.name}`, async ({
      page,
    }) => {
      // Single 1920x1080 SwiftShader boot plus minimal selection states measured 19.6-23.0s on Azure westus (CI run 49411453051).
      if (viewport.width >= 1920) test.setTimeout(60_000);
      await page.setViewportSize(viewport);
      await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');

      const states = await group.measure(page, viewport);
      expect(states.length).toBeGreaterThanOrEqual(group.minimum);
      const table = states.map(describe).join('\n  ');
      const reference = states[0]!;

      // Every assertion is soft, so one red run lists every state that differs
      // rather than the first.
      for (const state of states) {
        expect.soft(
          Math.abs(state.height - reference.height),
          `${state.state}: the bar is ${state.height}px tall against ${reference.height}px with `
            + `${reference.state}; the bar's height must not depend on the selection.\n  ${table}`,
        ).toBeLessThanOrEqual(SAME_PX);
        expect.soft(
          Math.abs(state.top - reference.top),
          `${state.state}: the bar's top edge is at ${state.top} against ${reference.top} with `
            + `${reference.state}; the bar must not move when the selection changes.\n  ${table}`,
        ).toBeLessThanOrEqual(SAME_PX);
        // What varies lives INSIDE the band — and fits. A band kept fixed by
        // clipping a villager's palette would pass the two checks above.
        if (state.scrollsInsideTheBand) continue;
        expect.soft(
          state.scrollHeight,
          `${state.state}: the bar's content (${state.scrollHeight}px) must fit its `
            + `${state.clientHeight}px box without a vertical scroll.\n  ${table}`,
        ).toBeLessThanOrEqual(state.clientHeight + 1);
      }
      // An exception is named per state and viewport (none since work 148 M1),
      // and it is still reachable: rule (b) says what the band cannot show scrolls.
      const excepted = states.filter((state) => state.scrollsInsideTheBand);
      expect(excepted.map((state) => state.state)).toEqual(group.excepted(viewport));
      for (const state of excepted) {
        expect.soft(
          state.scrollHeight,
          `${state.state} is excepted because ${state.scrollsInsideTheBand}, yet its content `
            + `(${state.scrollHeight}px) fits the ${state.clientHeight}px band: the exception is `
            + `stale — delete it and let the state be held like the others.\n  ${table}`,
        ).toBeGreaterThan(state.clientHeight);
      }
    });
  }
}
