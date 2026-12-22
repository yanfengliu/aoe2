// Selection panel factory: signature-cached HTML render + per-tick
// command-button rebind. Render helpers live in `selectionPanel/render.ts`
// to keep this file under 500 LOC.

import type { UnitStance } from '../../game/simulation/unitStance';
import type { UnitFormation } from '../../game/simulation/unitFormation';
import type {
  ActionType, GarrisonRelease, UnitCardOrder,
  BuildableBuildingType,
  EconomyResourceKind,
  EconomyState,
  MarketActionType,
  PlayerResources,
  PopulationState,
  ResearchableTechnologyType,
  SelectionState,
  TrainableUnitType,
} from '../../game/simulation/types';

import { createPortraitPainter } from './selectionPanel/portraitOwner';
import { formatEntityName, formatSelectionName } from './displayNames';
import {
  renderFormationButtons,
  renderStanceButtons,
  renderSelectionActivity, renderSelectionHealth,
  renderSelectionDetails,
  renderSelectionIcons,
} from './selectionPanel/render';
import {
  buildAvailabilitySignature,
  renderBuildButtons,
  renderBuildPageTabs,
} from './selectionPanel/buildPalette';
import {
  buildGrid,
  isBuildPageId,
  partitionBuildOptions,
  resolveActiveBuildPage,
  type BuildPageId,
} from './selectionPanel/buildPages';
// Test surfaces use renderSelectionIcons directly; preserve the export
// path for backward compatibility with existing test imports.
export { renderSelectionIcons } from './selectionPanel/render';
// The build palette moved to `selectionPanel/buildPalette.ts` when DE's two
// build pages landed; the re-export keeps the import path tests already use.
export { renderBuildButtons } from './selectionPanel/buildPalette';
// The command-card button markup lives in `selectionPanel/buttons.ts`; the
// re-exports keep the import path tests and callers already use.
export {
  renderActionButtons,
  renderMarketButtons,
  renderResearchButtons,
  renderTrainButtons,
  renderTributeButtons,
} from './selectionPanel/buttons';
import {
  commandCostsByHook, renderUnitOrder, renderDropOffButton, renderDropRelicButton, renderGatherPointButton, renderSeekShelterButton,
  renderActionButtons,
  renderMarketButtons,
  renderResearchButtons,
  renderTrainButtons,
  renderTributeButtons,
} from './selectionPanel/buttons';
import { labelCommandKeys, commandReasons, renderCommandGroup } from './selectionPanel/commandGroup';
import { cardBuildingTypeOf, inBuildingCardSlotOrder } from './buildingCardKeys';
import {
  groupPanelGesture,
  refreshGroupPanelHealth,
  selectionAfterGroupPanelClick,
  selectionGroupMembers,
  type GroupMember,
} from './selectionPanel/groupPanel';
import { createGarrisonPanel } from './selectionPanel/garrisonPanel';
import { trackPanelPress } from './selectionPanel/pressHold';
import { listenForGroupPanelClicks } from './selectionPanel/groupPanelInput';
import { renderProductionQueue } from './selectionPanel/productionQueue';

export interface SelectionPanelDeps {
  getEconomyState(): EconomyState;
  getRenderState?(): import('../../game/simulation/types').RenderState;
  gatherPoint: { active(selection: SelectionState): boolean; press(id: number): void };
  unitOrders: { active(selection: SelectionState): string | null; press(order: UnitCardOrder): void };
  issueDropOffResources(): boolean;
  issueDropRelic(): boolean;
  issueSeekShelter(): boolean;
  issueAction(actionType: ActionType, release?: GarrisonRelease): boolean;
  setSelectionStance(stance: UnitStance): boolean;
  setSelectionFormation(formation: UnitFormation): boolean;
  queueTrainUnit(unitType: TrainableUnitType): boolean;
  queueResearch(technologyType: ResearchableTechnologyType): boolean;
  issueMarketAction(actionType: MarketActionType): boolean;
  /** Tribute (spec §6.8): send 100 of a resource to another player. */
  sendTribute(toOwner: number, resource: EconomyResourceKind): boolean;
  /** The other players a tribute could go to, and the human's current fee. */
  getTributeTargets(): { owners: number[]; feeRate: number };
  beginBuildingPlacement(buildingType: BuildableBuildingType): boolean;
  /** Puts an armed placement away again, leaving the builders selected. */
  cancelBuildingPlacement(): boolean;
  /** A unit's hit points now, for its icon's bar in the group panel. */
  getEntityHealth(id: number): { currentHp: number; maxHp: number } | null;
  /** A player's population, which the production queue reads (work 148 M1). */
  getPopulation(owner: number): PopulationState | null;
  /** Keeps exactly these of the selected units selected, in the selection's
   *  order: the group panel's clicks (work 146 M2). */
  keepSelected(ids: readonly number[]): void;
}

export interface SelectionPanelHandle {
  buildShortcuts: { isOpen(): boolean; dismiss(): void };
  /** One HUD frame. `force` draws the selection now even under a press: a key
   *  that acts on the card must find the card of the selection now (work 142),
   *  whatever the mouse is doing (review round 1 of work 146 M2). */
  update(selectionState: SelectionState, playerResources: PlayerResources, options?: { force?: boolean }): void;
  destroy(): void;
}

// Redraw the panel only when the selection, available orders or prices change.
export function createSelectionPanel(
  selectionPanel: HTMLElement | null,
  deps: SelectionPanelDeps,
): SelectionPanelHandle {
  if (!selectionPanel) {
    return { update: () => {}, destroy: () => {}, buildShortcuts: { isOpen: () => false, dismiss: () => {} } };
  }

  const paintPortraits = createPortraitPainter(selectionPanel, deps.getRenderState);
  let lastSelectionSignature = '';
  // What is selected, its page and its placement: a change of these is drawn
  // even under a press (`pressHold.ts`), since the card it pressed is gone.
  let lastStructureKey = '';
  const press = trackPanelPress(selectionPanel);
  // The group panel's members as last drawn, in the selection's order, which
  // its clicks act on (work 146 M2).
  let lastMembers: GroupMember[] = [];
  const health = (id: number) => deps.getEntityHealth(id);
  const garrison = createGarrisonPanel(selectionPanel, health, order => deps.issueAction('ungarrison', order));
  // Delegate to the panel so icons can be redrawn during a click.
  const stopGroupClicks = listenForGroupPanelClicks(selectionPanel, (icon, event) => {
    const next = selectionAfterGroupPanelClick(lastMembers, Number(icon.dataset.selectionMember), groupPanelGesture(event));
    const current = lastMembers.map((member) => member.id);
    if (next.length === current.length && next.every((id, index) => id === current[index])) return;
    deps.keepSelected(next);
  });
  // Keep the visible page in place after a choice. Its shortcuts close
  // until a tab is pressed again, even if it is the same tab.
  let chosenBuildPage: BuildPageId | null = null;
  let buildKeysOpen = false;
  let lastSelectionKey = '';
  let lastSelectionState: SelectionState | null = null;
  let lastPlayerResources: PlayerResources | null = null;

  function update(
    selectionState: SelectionState,
    playerResources: PlayerResources,
    options: { force?: boolean } = {},
  ): void {
    const el = selectionPanel;
    if (!el) {
      return;
    }
    garrison.update(selectionState.garrison);
    lastSelectionState = selectionState;
    lastPlayerResources = playerResources;

    // Every price the card quotes is the simulation's, from the seam the
    // charge reads (spec §14.2); the panel prices nothing itself.
    const costs = commandCostsByHook(selectionState.commandCosts);
    const costOf = (buildingType: BuildableBuildingType): Partial<PlayerResources> | undefined =>
      costs.get(`build-${buildingType}`)?.cost;
    const buildPages = partitionBuildOptions(selectionState.buildOptions);
    const selectionKey = JSON.stringify([
      selectionState.selectedEntityIds, selectionState.selectedEntityType,
    ]);
    if (selectionKey !== lastSelectionKey) {
      lastSelectionKey = selectionKey;
      chosenBuildPage = null;
      buildKeysOpen = false;
    }
    const activeBuildPage = resolveActiveBuildPage(
      chosenBuildPage,
      buildPages,
      selectionState.placementMode,
    );
    // The queue names a unit the population holds, and a held queue does not
    // change while the houses go up, so the owner's population redraws it too
    // (work 148 M1, review round 1).
    const queuePopulation = selectionState.queue.length > 0 && selectionState.owner !== null
      ? deps.getPopulation(selectionState.owner)
      : null;
    const settingFlag = deps.gatherPoint.active(selectionState);
    const activeOrder = deps.unitOrders.active(selectionState);
    const signature = JSON.stringify([
      selectionState, settingFlag, activeOrder,
      selectionState.buildOptions.length > 0
        ? buildAvailabilitySignature(
            selectionState.buildOptions, playerResources, costOf)
        : null,
      activeBuildPage, chosenBuildPage, buildKeysOpen, // the chosen flag is drawn too (work 142's keys read it)
      queuePopulation,
    ]);
    const structureKey = JSON.stringify([
      selectionKey, selectionState.placementMode, activeBuildPage, chosenBuildPage, buildKeysOpen,
    ]);
    // The group panel's bars follow the hit points on every frame, in place;
    // hit points are not in the signature, so a change of hit points alone
    // redraws nothing.
    if (signature === lastSelectionSignature
      || (press.held && !options.force && structureKey === lastStructureKey)) {
      refreshGroupPanelHealth(el, health);
      paintPortraits(selectionState);
      return;
    }
    lastSelectionSignature = signature;
    lastStructureKey = structureKey;

    const focusedElement = el.contains(document.activeElement)
      && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const focusedCommand = focusedElement?.dataset.command ?? null;
    const focusedBuildPage = focusedElement?.dataset.buildPage ?? null;
    const focusedMember = focusedElement?.dataset.selectionMember ?? null;

    const economyState = deps.getEconomyState();
    const selectionIcons = renderSelectionIcons(selectionState, economyState, health);
    const isGroup = selectionState.selectedEntityIds.length > 1;
    lastMembers = isGroup ? selectionGroupMembers(selectionState) : [];
    const selectionDetails = renderSelectionDetails(selectionState);

    // Keep the queue after the deck so training never moves the buttons.
    const productionQueue = renderProductionQueue(selectionState.queue, queuePopulation, selectionState.rallyPoint?.inside);
    // Placement mode is announced INSIDE the Build group's heading, never as a
    // sibling section of the bar. As a third flex sibling between the summary
    // and the deck it took its width out of the build palette — the only thing
    // in the bar allowed to shrink — and a 269px palette became a 31px sliver
    // at 1280x720 (defect register, 2026-09-02).
    const placementMarkup = selectionState.placementMode
      ? `<div class="hud-placement-status" data-placement-status>
          <span class="hud-placement-status__mode" data-placement-mode>Placing: ${formatEntityName(selectionState.placementMode)}</span>
          <span class="hud-placement-status__hint">Choose a clear map tile</span>
        </div>`
      : '';

    // DE's command card shows ONE build page at a time (spec §14.1), so only
    // the active page's cards are drawn; the toggle in the heading is what
    // reaches the other page.
    const reasons = commandReasons(selectionState);
    const activePageOptions = buildPages[activeBuildPage];
    const buildButtons = activePageOptions.length > 0
      ? renderBuildButtons(
        buildGrid(activePageOptions),
        playerResources,
        selectionState.placementMode,
        costOf,
        reasons,
        selectionState.civ,
      )
      : '';
    const dropOff = selectionState.dropOff && !selectionState.placementMode
      ? renderDropOffButton(selectionState.dropOff, !!buildButtons) : '';
    const seek = !selectionState.placementMode && selectionState.selectedEntityType !== 'fishing-ship'
      ? renderSeekShelterButton() : '';
    const orders = selectionState.placementMode ? [] : selectionState.unitOrders ?? [];
    const stop = orders.includes('stop') ? renderUnitOrder('stop', false, !!buildButtons) : '';
    const ground = orders.filter(order => order !== 'stop');
    const mapButtons = (selectionState.dropRelic ? renderDropRelicButton() : '')
      + ground.map(order => renderUnitOrder(order, activeOrder === order)).join('');
    const buildPageTabs = selectionState.buildOptions.length > 0
      ? renderBuildPageTabs(buildPages, activeBuildPage) + dropOff + seek + stop
      : '';
    // Only a selection with a build palette can be placing; the fallback keeps
    // the status visible if that ever stops being true.
    const placementOutsideDeck = buildButtons ? '' : placementMarkup;
    // A building's buttons are drawn in DE's slot order (work 142 M2b-2).
    const building = cardBuildingTypeOf(selectionState, economyState.buildings);
    const card = inBuildingCardSlotOrder(selectionState, building);
    const flag = selectionState.rallyPoint === undefined ? '' : renderGatherPointButton(settingFlag, !!selectionState.rallyPoint);
    const extra = [flag, !buildButtons && dropOff, !buildButtons && stop].filter(Boolean);
    const actionButtons = renderActionButtons(card.actionOptions) + extra.join('');
    const trainButtons = renderTrainButtons(card.trainOptions, reasons, costs);
    const marketButtons = renderMarketButtons(card.marketOptions, reasons, costs);
    // Tribute rides the Market card: buttons exist only while a completed own
    // Market is selected, which is exactly when marketOptions is non-empty.
    const tribute = selectionState.marketOptions.length > 0
      ? deps.getTributeTargets()
      : { owners: [], feeRate: 0 };
    const tributeTargetCount = tribute.owners.length * 4;
    const tributeButtons = renderTributeButtons(tribute.owners, tribute.feeRate);
    const researchButtons = renderResearchButtons(
      card.visibleResearchOptions,
      selectionState.researchOptions,
      reasons,
      costs,
      selectionState.civ,
    );

    const commandGroups = [
      renderCommandGroup('orders', 'Map orders', mapButtons, ground.length + Number(!!selectionState.dropRelic)),
      renderCommandGroup(
        'stance',
        'Stance',
        renderStanceButtons(selectionState.stanceOptions, selectionState.stance),
        selectionState.stanceOptions.length,
      ),
      renderCommandGroup(
        'formation',
        'Formation',
        renderFormationButtons(selectionState.formationOptions, selectionState.formation),
        selectionState.formationOptions.length,
      ),
      renderCommandGroup('action', 'Orders', actionButtons, selectionState.actionOptions.length + extra.length),
      renderCommandGroup('train', 'Train', trainButtons, selectionState.trainOptions.length),
      renderCommandGroup('market', 'Trade', marketButtons, selectionState.marketOptions.length),
      renderCommandGroup(
        'research',
        'Research',
        researchButtons,
        selectionState.visibleResearchOptions.length,
      ),
      renderCommandGroup(
        'tribute',
        tribute.owners.length > 1 ? `Tribute · ${tribute.owners.length} players` : 'Tribute',
        tributeButtons,
        tributeTargetCount,
      ),
      renderCommandGroup(
        'build',
        'Build',
        buildButtons,
        activePageOptions.length,
        placementMarkup,
        buildPageTabs,
        `data-build-page="${activeBuildPage}" data-build-page-chosen="${buildKeysOpen}"`,
      ),
    ].join('');

    // Who is selected and what they are — one block, so the command deck beside
    // it gets the rest of the bar. Grouping these three was what let the build
    // palette fit on screen at all once the panel became a bottom bar.
    const empty = !selectionState.selectedEntityIds.length && !placementMarkup && !commandGroups && !productionQueue;
    el.innerHTML = `
      <div class="hud-selection-summary${empty ? ' hud-selection-summary--empty' : ''}${isGroup ? ' hud-selection-summary--group' : ''}">
        <div class="hud-selection-heading">
          <div class="hud-label">Selection</div>
          <div class="hud-selection-name" data-selection-name${isGroup ? ` data-tooltip="${formatSelectionName(selectionState)}"` : ''}>${formatSelectionName(selectionState)}</div>
          ${renderSelectionActivity(selectionState)}
          ${renderSelectionHealth(selectionState)}
        </div>
        ${selectionIcons}
        ${selectionDetails}
      </div>
      ${placementOutsideDeck}
      ${commandGroups ? `<div class="hud-command-deck" data-command-deck>${commandGroups}</div>` : ''}
      ${productionQueue}
    `;
    paintPortraits(selectionState);
    labelCommandKeys(el, building, selectionState);

    el.querySelectorAll<HTMLButtonElement>('[data-command^="train-"]').forEach((button) => {
      const unitType = button.dataset.command?.replace('train-', '') as TrainableUnitType | undefined;
      if (!unitType) {
        return;
      }
      button.addEventListener('click', () => {
        deps.queueTrainUnit(unitType);
      });
    });
    el.querySelector<HTMLButtonElement>('[data-command="set-gather-point"]')?.addEventListener('click', () => {
      if (selectionState.selectedEntityId !== null) deps.gatherPoint.press(selectionState.selectedEntityId);
    });
    for (const order of orders) {
      el.querySelector(`[data-command="${order}"]`)?.addEventListener('click', () => deps.unitOrders.press(order));
    }
    el.querySelector('[data-command="seek-shelter"]')?.addEventListener('click', () => deps.issueSeekShelter());
    el.querySelector('[data-command="drop-off"]')?.addEventListener('click', () => deps.issueDropOffResources());
    el.querySelector('[data-command="drop-relic"]')?.addEventListener('click', () => deps.issueDropRelic());
    el.querySelectorAll<HTMLButtonElement>('[data-command^="action-"]').forEach((button) => {
      const actionType = button.dataset.command?.replace('action-', '') as ActionType | undefined;
      if (!actionType) {
        return;
      }
      button.addEventListener('click', () => {
        deps.issueAction(actionType);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="stance-"]').forEach((button) => {
      const stance = button.dataset.command?.replace('stance-', '') as UnitStance | undefined;
      if (!stance) {
        return;
      }
      button.addEventListener('click', () => {
        deps.setSelectionStance(stance);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="formation-"]').forEach((button) => {
      const formation = button.dataset.command
        ?.replace('formation-', '') as UnitFormation | undefined;
      if (!formation) {
        return;
      }
      button.addEventListener('click', () => {
        deps.setSelectionFormation(formation);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="market-"]').forEach((button) => {
      const actionType = button.dataset.command?.replace('market-', '') as MarketActionType | undefined;
      if (!actionType) {
        return;
      }
      button.addEventListener('click', () => {
        deps.issueMarketAction(actionType);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="tribute-"]').forEach((button) => {
      // data-command="tribute-<owner>-<resource>".
      const parts = button.dataset.command?.split('-');
      const toOwner = Number(parts?.[1]);
      const resource = parts?.[2] as EconomyResourceKind | undefined;
      if (!Number.isInteger(toOwner) || !resource) return;
      button.addEventListener('click', () => {
        deps.sendTribute(toOwner, resource);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="research-"]').forEach((button) => {
      const technologyType = button.dataset.command?.replace(
        'research-',
        '',
      ) as ResearchableTechnologyType | undefined;
      if (!technologyType) {
        return;
      }
      button.addEventListener('click', () => {
        deps.queueResearch(technologyType);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-command^="build-"]').forEach((button) => {
      const buildingType = button.dataset.command?.replace('build-', '') as BuildableBuildingType | undefined;
      if (!buildingType) {
        return;
      }
      button.addEventListener('click', () => {
        buildKeysOpen = false;
        // A second click on the card that armed it puts it away again — DE's
        // own toggle, and one of the three ways out of placement mode this
        // panel had none of before v0.3.223.
        if (selectionState.placementMode === buildingType) {
          deps.cancelBuildingPlacement();
          return;
        }
        deps.beginBuildingPlacement(buildingType);
      });
    });

    el.querySelectorAll<HTMLButtonElement>('button[data-build-page]').forEach((button) => {
      const page = button.dataset.buildPage;
      if (!isBuildPageId(page)) return;
      button.addEventListener('click', () => {
        if (buildKeysOpen && chosenBuildPage === page) return;
        buildKeysOpen = true;
        chosenBuildPage = page;
        if (lastSelectionState && lastPlayerResources) update(lastSelectionState, lastPlayerResources);
      });
    });

    if (focusedCommand) {
      const replacement = [...el.querySelectorAll<HTMLButtonElement>('[data-command]')]
        .find((button) => button.dataset.command === focusedCommand);
      replacement?.focus({ preventScroll: true });
    } else if (focusedBuildPage) {
      // Switching pages replaces the tab that was clicked; keyboard focus has
      // to survive it or a Tab-driven player is thrown back to the top.
      el.querySelector<HTMLButtonElement>(`button[data-build-page="${focusedBuildPage}"]`)
        ?.focus({ preventScroll: true });
    } else if (focusedMember) {
      // A group panel icon keeps the focus by its unit across a redraw, while
      // the unit is still selected (review round 1).
      [...el.querySelectorAll<HTMLButtonElement>('[data-selection-member]')]
        .find((icon) => icon.dataset.selectionMember === focusedMember)
        ?.focus({ preventScroll: true });
    }
  }

  return {
    update,
    buildShortcuts: {
      isOpen: () => buildKeysOpen,
      dismiss() {
        buildKeysOpen = false;
        if (lastSelectionState && lastPlayerResources) update(lastSelectionState, lastPlayerResources, { force: true });
      },
    },
    destroy() {
      garrison.destroy();
      press.dispose();
      stopGroupClicks();
    },
  };
}
