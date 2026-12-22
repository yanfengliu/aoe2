// DE's command-card keys (work 142): a grid key presses the button of the
// selected card that DE puts on that key, so a key does exactly what a click on
// the button does, availability and refusals included. The keys and their
// sources are in `src/ui/hud/commandCardKeys.ts` and, for the buildings,
// `src/ui/hud/buildingCardKeys.ts`.
//
// A villager's card is DE's two steps: on its first page Q opens the Economic
// Buildings page and W the Military Buildings page (a click on a page tab
// opens it too), and the next key builds that page's building in its slot.
// Choosing a building, or another selection, returns the card to its first
// page. A key on a card with DE keys that holds no button there does nothing.
//
// A unit's card (work 142 M2b-1): a key presses the stance, formation or Fish
// Trap button that holds it, and the military card, the card of a unit with
// stances, arms its three ground orders by key: Q patrol, R attack-move and T
// attack-ground, T only when a selected unit may attack the ground. A
// building's card (work 142 M2b-2) owns the grid: a key presses the button DE
// puts on it there, the first that is not locked when a line's tiers share it,
// and a key whose button this game lacks does nothing.

import type { SimulationBridge } from '../../game/simulation/createSimulationBridge';
import type { BuildableBuildingType } from '../../game/simulation/types';
import { buildingCardKeyOf, cardBuildingTypeOf, hasBuildingCardKeys } from '../../ui/hud/buildingCardKeys';
import {
  BUILD_PAGE_KEYS,
  GRID_KEYS,
  unitCardKeyOf,
  usesBuildPageKeys,
  VILLAGER_BUILD_SLOTS,
  type GridKey,
} from '../../ui/hud/commandCardKeys';
import { isBuildPageId, type BuildPageId } from '../../ui/hud/selectionPanel/buildPages';

interface HotkeyRegistryLike {
  register(spec: { key: string; shift?: boolean }, handler: () => void): void;
}

const SELECTION_PANEL = '.hud-panel--selection';

export function registerCommandCardHotkeys(deps: {
  hotkeyRegistry: HotkeyRegistryLike;
  // A getter: createApp swaps the bridge on save-load.
  bridgeRef: () => SimulationBridge;
  hudRoot: HTMLElement;
  cardsEnabled?: () => boolean;
  // Redraws the selection panel for the selection now: the HUD redraws it a
  // frame after a click, and a key pressed in between must find the new card.
  syncSelectionPanel: () => void;
}): () => void {
  const { hotkeyRegistry, bridgeRef, hudRoot, syncSelectionPanel } = deps;
  // The selection panel owns the open page for both dispatch and tooltips.
  const onPanelClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(SELECTION_PANEL)) return;
    syncSelectionPanel();
  };
  hudRoot.addEventListener('click', onPanelClick, true);

  const openPageOf = (panel: Element): BuildPageId | null => {
    const group = panel.querySelector<HTMLElement>('[data-command-group="build"]');
    const page = group?.dataset.buildPage;
    return group?.dataset.buildPageChosen === 'true' && isBuildPageId(page) ? page : null;
  };

  // DE's slot shows one tier of a line at a time; this card can draw several,
  // a later one locked until the one before is researched, so the key takes
  // the first it may press.
  const pressBuildingKey = (panel: Element, buildingType: string, key: GridKey, batch: boolean): void => {
    const button = [...panel.querySelectorAll<HTMLButtonElement>('[data-command]')]
      .find(el => !el.disabled && buildingCardKeyOf(buildingType, el.dataset.command ?? '') === key);
    if (!button) return;
    if (!batch) button.click();
    else if (button.dataset.command?.startsWith('train-')) {
      button.dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true, cancelable: true }));
    }
  };

  // Order icons and their keys share eligibility, feedback and cursor state.
  const pressUnitKey = (panel: Element | null, key: GridKey): void => {
    if (!panel) return;
    [...panel.querySelectorAll<HTMLButtonElement>('[data-command]')]
      .find(button => unitCardKeyOf(button.dataset.command ?? '') === key)?.click();
  };

  const pressVillagerKey = (panel: Element, key: GridKey): void => {
    const page = openPageOf(panel);
    if (!page) {
      const opening = (Object.keys(BUILD_PAGE_KEYS) as BuildPageId[]).find((id) => BUILD_PAGE_KEYS[id] === key);
      const tab = opening ? panel.querySelector<HTMLButtonElement>(`button[data-build-page="${opening}"]`) : null;
      if (tab) tab.click();
      else pressUnitKey(panel, key);
      return;
    }
    const card = [...panel.querySelectorAll<HTMLButtonElement>('[data-command^="build-"]')].find((button) => {
      const slot = VILLAGER_BUILD_SLOTS[button.dataset.command?.slice('build-'.length) as BuildableBuildingType];
      return slot?.page === page && slot.key === key;
    });
    // An empty slot leaves the page open, as an empty slot of DE's grid does.
    card?.click();
  };

  for (const key of GRID_KEYS) {
    const press = (batch: boolean) => {
      if (deps.cardsEnabled?.() === false) return;
      // Which card answers is the SELECTION's, never the panel's: the panel
      // redraws a frame after a click, so a key pressed in between would
      // otherwise go to the card of the selection before.
      syncSelectionPanel();
      const state = bridgeRef().getSelectionState();
      const panel = hudRoot.querySelector(SELECTION_PANEL);
      if (usesBuildPageKeys(state)) {
        if (panel && !batch) pressVillagerKey(panel, key);
        return;
      }
      // The card of a group of buildings is its primary's (review round 9).
      const type = cardBuildingTypeOf(state, bridgeRef().getEconomyState().buildings);
      if (type && hasBuildingCardKeys(type)) {
        if (panel) pressBuildingKey(panel, type, key, batch);
        return;
      }
      if (!batch) pressUnitKey(panel, key);
    };
    hotkeyRegistry.register({ key }, () => press(false));
    hotkeyRegistry.register({ key, shift: true }, () => press(true));
  }
  // P armed patrol until work 142 M2b-1; DE's PATROL is the military card's Q.
  // The registry's own dispose drops the keys; this drops the tab listener.
  return () => { hudRoot.removeEventListener('click', onPanelClick, true); };
}
