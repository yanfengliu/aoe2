import { createRallyFlag } from './rallyFlag';
import { HUMAN_PLAYER_ID } from '../../game/simulation/prototypeScenario';
import { TRIBUTE_AMOUNT } from '../../game/simulation/tributeRules';
import type { SimulationBridge } from '../../game/simulation/simulationBridgeTypes';
import type { UnitStance } from '../../game/simulation/unitStance';
import type { UnitFormation } from '../../game/simulation/unitFormation';
import type {
  ActionType, GarrisonRelease,
  BuildableBuildingType,
  EconomyState,
  HudState,
  MarketActionType,
  ResearchableTechnologyType,
  RenderState,
  SelectionState,
  DebugSnapshotReader,
  TrainableUnitType,
} from '../../game/simulation/types';
import type { SaveBlob } from '../../game/simulation/saveSchema';
import { createTooltipController } from './tooltips';
import { preparePortraits } from './icons/portrait';
import { HUD_TEMPLATE_HTML } from './hudTemplate';
import { createToastController, showCommandRejections, type ToastHandle } from './toast';
import {
  createDebugOverlayController,
  type DebugOverlayMode,
  type DebugPerformance,
} from './debugOverlay';
import { createPostGameSummary } from './postGameSummary';
import { writeAttribute, writeData, writeText } from './hudDomWrites';
import { createSaveLoadPanel } from './saveLoadPanel';
import { countdownChipView } from './countdownChip';
import { formatAgeName } from './displayNames';
import { createClockReadout } from './gameSpeedReadout';
import { drawMinimap, minimapCameraSignature, minimapContentSignature } from './minimap';
import { mountMinimapInput } from './minimapInput';
import { cancelBuildingPlacement } from '../../app/cancelBuildingPlacement';
import { createSelectionPanel, type SelectionPanelDeps } from './selectionPanel';
import { createGameMenu } from './gameMenu';

interface HudCameraState {
  scrollX: number;
  scrollY: number;
  zoom: number;
  width: number;
  height: number;
  viewX: number;
  viewY: number;
  viewWidth: number;
  viewHeight: number;
  // Visible iso-pixel rectangle's 4 corners in CELL space, polygon order (full-review M8).
  viewCorners: readonly { cellX: number; cellY: number }[];
}

interface HudBridge {
  getHudState(): HudState;
  getRenderState(): RenderState;
  getEconomyState(): EconomyState;
  getSelectionState(): SelectionState;
  getCameraState(): HudCameraState | null;
  centerCameraOnWorldPosition(worldX: number, worldY: number): void;
  // v0.3.223: a RIGHT click on the minimap is an order at that cell, the same
  // meaning the world's right-click has. See minimapInput.ts.
  issueContextCommand(cellX: number, cellY: number, queue?: boolean): boolean;
  gatherPoint: SelectionPanelDeps['gatherPoint'];
  issueDropOffResources(): boolean;
  issueDropRelic(): boolean;
  issueSeekShelter(): boolean;
  issueAction(actionType: ActionType, release?: GarrisonRelease): boolean;
  setSelectionStance(stance: UnitStance): boolean;
  setSelectionFormation(formation: UnitFormation): boolean;
  queueTrainUnit(unitType: TrainableUnitType): boolean;
  queueResearch(technologyType: ResearchableTechnologyType): boolean;
  issueMarketAction(actionType: MarketActionType): boolean;
  sendTribute: SimulationBridge['sendTribute'];
  listTributeTargets(): number[];
  humanTributeFeeRate(): number;
  beginBuildingPlacement(buildingType: BuildableBuildingType): boolean;
  // v0.3.223: the build card toggles OFF on a second click, which needs the
  // selection round-trip in cancelBuildingPlacement.ts.
  getSelectedEntityRefs: SimulationBridge['getSelectedEntityRefs'];
  select: SimulationBridge['select'];
  // Work 146 M2: each icon of the group panel draws its unit's hit points.
  getEntityHealth: SimulationBridge['getEntityHealth'];
  getPopulationState: SimulationBridge['getPopulationState'];
  // Slice 11: drain the oldest pending rejection for a toast; null when none.
  consumeCommandRejection(): string | null;
  // Read only when an F2 mode needs them.
  getDebugSnapshot: DebugSnapshotReader;
  getDebugPerformance?(): DebugPerformance;
  // FU5: serialize the live simulation for the HUD Save button. The HUD
  // writes the returned blob to localStorage and triggers a download.
  saveGame(): SaveBlob;
  // FU5 (widened in Spec 2 v0.1.5 AO-5): swap the running simulation with
  // one rehydrated from `blob`. `createApp` owns the bridge + scene
  // wiring so it implements this callback and rewires the scene, HUD, and
  // browser test API to the new bridge. **Returns a Promise** so async
  // work (e.g., the new RecordingService.start() in Spec 2's
  // rebuildAnnotationStack helper) can be awaited; the saveLoadPanel
  // shows the success toast only after the promise resolves and a
  // failure toast on rejection. Throws / rejects on schema mismatch.
  loadGame(blob: SaveBlob): Promise<void>;
  // Slice 5 (v0.1.12): the unified "Replay…" HUD button — opens the
  // ReplayLoadDialog (live session / prior session / file). Optional so old
  // callers can omit the wiring (the button stays inert).
  openReplayLoadDialog?(): void;
  // Lets the HUD listen to enter/exit replay events; the unified button
  // is disabled while replay mode is already active. Optional so tests
  // can omit the subscription surface.
  isReplayMode?(): boolean;
  subscribeReplayModeChange?(listener: () => void): () => void;
  // v0.1.95: game-menu wiring — pause while the menu overlays, restart, quit.
  // All optional so tests and the headless HUD can omit them.
  setPaused?(paused: boolean): void;
  isPaused?(): boolean;
  isPlayerPaused?(): boolean;
  onRestart?(): void;
  onQuit?(): void;
}

// Slice 11: debug-overlay mode type remains part of the HUD facade.
export type { DebugOverlayMode } from './debugOverlay';

export interface HudController {
  // Slice 11: the HUD cycles and renders text summaries for debug modes.
  getDebugOverlayMode(): DebugOverlayMode;
  cycleDebugOverlayMode(): DebugOverlayMode;
  // v0.1.95: open/close the in-game menu. createApp binds the Esc key to this
  // through the HotkeyRegistry; the ☰ button is wired inside the controller.
  toggleGameMenu(): void;
  // v0.3.223: the Escape stack (`escapeLayers.ts`) needs to ask whether the
  // menu is the topmost layer and to close it WITHOUT toggling — a toggle
  // reopens it when something above it has already taken the key.
  isMatchResultOpen(): boolean;
  dismissMatchResult(): void;
  isGameMenuOpen(): boolean;
  closeGameMenu(): void;
  // Spec 2 (annotation-ui v0.1.5) AO-5: expose the toast handle so
  // RecordingService.onPersistenceError can surface IDB failures (quota
  // exceeded, transaction abort) and MarkerListPanel can toast on
  // stale-ref clicks. The toast queue / DOM is private to this
  // controller; only the showToast entry point is exported.
  toastHandle: ToastHandle;
  // Iter-3 V3-11 / iter-2 M2-6 / iter-1 H-7: tear-down hook so HMR,
  // browser-test teardown, or any future "reset to title" path can
  // cancel the per-frame RAF loop, drop window-level listeners, and
  // dispose the debug overlay. Loading a saved game reuses this controller.
  destroy(): void;
  /** Redraws the selection panel for the selection NOW, not at the next frame,
   *  so a key pressed right after a click finds the clicked card (work 142). */
  refreshSelectionPanel(): void;
}

/** What the selection panel needs from the bridge. */
export type SelectionPanelBridge = Pick<
  HudBridge,
  | 'getEconomyState' | 'issueDropOffResources' | 'issueDropRelic' | 'issueSeekShelter' | 'issueAction' | 'setSelectionStance' | 'setSelectionFormation'
  | 'queueTrainUnit' | 'queueResearch' | 'issueMarketAction' | 'sendTribute'
  | 'listTributeTargets' | 'humanTributeFeeRate' | 'beginBuildingPlacement'
  | 'getSelectionState' | 'getSelectedEntityRefs' | 'select' | 'getEntityHealth' | 'getPopulationState'
>;

/** The selection panel's wiring to the bridge, in one place so a test mounts
 *  the panel exactly as the HUD does. It carries no price: every price the
 *  panel quotes comes in the selection state, from the seam the charge reads. */
export function selectionPanelDepsFor(bridge: SelectionPanelBridge, gatherPoint: SelectionPanelDeps['gatherPoint']): SelectionPanelDeps {
  return {
    getEconomyState: () => bridge.getEconomyState(),
    gatherPoint,
    issueDropOffResources: () => bridge.issueDropOffResources(),
    issueDropRelic: () => bridge.issueDropRelic(),
    issueSeekShelter: () => bridge.issueSeekShelter(),
    issueAction: (actionType, release) => bridge.issueAction(actionType, release),
    setSelectionStance: (stance) => bridge.setSelectionStance(stance),
    setSelectionFormation: (formation) => bridge.setSelectionFormation(formation),
    queueTrainUnit: (unitType) => bridge.queueTrainUnit(unitType),
    queueResearch: (technologyType) => bridge.queueResearch(technologyType),
    issueMarketAction: (actionType) => bridge.issueMarketAction(actionType),
    sendTribute: (toOwner, resource) => bridge.sendTribute(toOwner, resource, TRIBUTE_AMOUNT),
    getTributeTargets: () => (
      { owners: bridge.listTributeTargets(), feeRate: bridge.humanTributeFeeRate() }
    ),
    beginBuildingPlacement: (buildingType) => bridge.beginBuildingPlacement(buildingType),
    cancelBuildingPlacement: () => cancelBuildingPlacement(bridge),
    getEntityHealth: (id) => bridge.getEntityHealth(id),
    getPopulation: (owner) => bridge.getPopulationState(owner),
    // The group panel's clicks keep a part of the selection, so its refs keep
    // their order and generations, and `select` marks a paused frame.
    keepSelected: (ids) => {
      const kept = new Set(ids);
      bridge.select(bridge.getSelectedEntityRefs().filter((ref) => kept.has(ref.id)));
    },
  };
}

export function createHudController(root: HTMLElement, bridge: HudBridge): HudController {
  root.innerHTML = HUD_TEMPLATE_HTML;
  preparePortraits(root);
  const rallyFlag = createRallyFlag(root);

  const teardownCallbacks: Array<() => void> = [rallyFlag.destroy];

  const food = root.querySelector<HTMLElement>('[data-hud="food"]');
  const wood = root.querySelector<HTMLElement>('[data-hud="wood"]');
  const gold = root.querySelector<HTMLElement>('[data-hud="gold"]');
  const stone = root.querySelector<HTMLElement>('[data-hud="stone"]');
  const resourceWorkers = Array.from(root.querySelectorAll<HTMLElement>('[data-resource-workers]'));
  const age = root.querySelector<HTMLElement>('[data-hud="age"]');
  const pop = root.querySelector<HTMLElement>('[data-hud="pop"]');
  const updateClock = createClockReadout(root);
  const matchSummary = root.querySelector<HTMLElement>('[data-hud="match-summary"]');
  const countdownChip = root.querySelector<HTMLElement>('[data-hud="countdown-chip"]');
  const countdownLabel = root.querySelector<HTMLElement>('[data-hud="countdown-label"]');
  const countdownValue = root.querySelector<HTMLElement>('[data-hud="countdown-value"]');
  const minimap = root.querySelector<HTMLCanvasElement>('[data-hud="minimap"]');
  const selectionPanel = root.querySelector<HTMLElement>('[data-hud="selection-panel"]');

  const tooltip = root.querySelector<HTMLElement>('[data-hud="tooltip"]');
  const toastContainer = root.querySelector<HTMLElement>('[data-hud="toast-container"]');
  const debugOverlay = root.querySelector<HTMLElement>('[data-hud="debug-overlay"]');
  // FU5: Save / Load controls live next to the top bar so they stay
  // available even while a large selection panel is open. The load
  // panel is hidden by default and toggled open by the Load button.
  const saveButton = root.querySelector<HTMLButtonElement>('[data-hud="save-button"]');
  const loadButton = root.querySelector<HTMLButtonElement>('[data-hud="load-button"]');
  const loadPanel = root.querySelector<HTMLElement>('[data-hud="load-panel"]');
  const loadSourceLocalStorageInput = root.querySelector<HTMLInputElement>(
    '[data-hud="load-source-localstorage"]',
  );
  const loadSourceLocalStorageLabel = root.querySelector<HTMLElement>(
    '[data-hud="load-source-localstorage-label"]',
  );
  const loadSourcePasteInput = root.querySelector<HTMLInputElement>(
    '[data-hud="load-source-paste"]',
  );
  const loadPasteTextarea = root.querySelector<HTMLTextAreaElement>(
    '[data-hud="load-paste-textarea"]',
  );
  const loadConfirmButton = root.querySelector<HTMLButtonElement>('[data-hud="load-confirm"]');
  const loadCancelButton = root.querySelector<HTMLButtonElement>('[data-hud="load-cancel"]');
  const replayLoadButtonEl = root.querySelector<HTMLButtonElement>(
    '[data-hud="replay-load-button"]',
  );
  // Slice 11: debug-overlay controller owns the F2 cycle, the mode
  // pointer and text summary.
  const debugOverlayController = createDebugOverlayController(debugOverlay, bridge.getDebugPerformance);
  teardownCallbacks.push(() => debugOverlayController.destroy());

  let lastMinimapContentSignature = '';
  let lastMinimapCameraSignature = '';
  let latestRenderState: RenderState | null = null;

  // Slice 11: tooltip mechanism — shared tooltip element + pointer/focus
  // event delegation on `root`. Any descendant with a `data-tooltip`
  // attribute surfaces its copy on hover.
  const tooltipController = createTooltipController(root, tooltip);
  teardownCallbacks.push(() => tooltipController.destroy());

  // Slice 11: toast stream for command rejections and FU5 save/load
  // outcomes. `showToast` is passed down into the save/load panel.
  const toastHandle = createToastController(toastContainer);
  const { showToast } = toastHandle;
  teardownCallbacks.push(toastHandle.clear);

  // Slice 8: post-game footer card + the result overlay it mounts; both hidden while the match runs.
  const postGameSummary = createPostGameSummary(matchSummary, root, HUMAN_PLAYER_ID);
  teardownCallbacks.push(() => postGameSummary.destroy());

  // FU5: Save / Load HUD panel. The bridge reference swaps on load, so
  // the panel calls through arrow closures that re-resolve `bridge`
  // each time.
  const saveLoadPanel = createSaveLoadPanel(
    {
      saveButton,
      loadButton,
      loadPanel,
      loadSourceLocalStorageInput,
      loadSourceLocalStorageLabel,
      loadSourcePasteInput,
      loadPasteTextarea,
      loadConfirmButton,
      loadCancelButton,
    },
    {
      saveGame: () => bridge.saveGame(),
      loadGame: (blob: SaveBlob) => bridge.loadGame(blob),
      showToast,
      isReplayMode: () => bridge.isReplayMode?.() ?? false,
    },
  );
  teardownCallbacks.push(() => saveLoadPanel.destroy());

  // Full-review H2: mark Save unavailable while a replay is playing. The panel
  // handler already refuses the save (the source-of-truth guard); aria-disabled
  // keeps the icon focusable so keyboard users can still reach its explanation.
  if (saveButton) {
    const refreshSaveDisabled = (): void => {
      const unavailable = bridge.isReplayMode?.() ?? false;
      saveButton.disabled = false;
      saveButton.setAttribute('aria-disabled', String(unavailable));
    };
    refreshSaveDisabled();
    const unsubscribeSaveDisabled = bridge.subscribeReplayModeChange?.(refreshSaveDisabled);
    teardownCallbacks.push(() => unsubscribeSaveDisabled?.());
  }

  // v0.1.95: the in-game menu (Esc / ☰). Save/Load/Replay live inside its markup
  // but are wired above via saveLoadPanel + the replay button; this only owns
  // open/close, pause-while-open, and Resume/Restart/Quit/Settings.
  const gameMenu = createGameMenu(root, {
    setPaused: bridge.setPaused ? (paused: boolean) => bridge.setPaused!(paused) : undefined,
    isPaused: bridge.isPaused ? () => bridge.isPaused!() : undefined,
    onRestart: bridge.onRestart ? () => bridge.onRestart!() : undefined,
    onQuit: bridge.onQuit ? () => bridge.onQuit!() : undefined,
    cycleDebugOverlay: () => debugOverlayController.cycleMode(),
    subscribeDebugOverlayModeChange: debugOverlayController.subscribeModeChange,
  });
  teardownCallbacks.push(() => gameMenu.destroy());

  if (replayLoadButtonEl) {
    // The unified "Replay…" button. Marked unavailable while replay mode is
    // already active (re-entry guard), but kept focusable for its tooltip.
    // Subscribes to replayController mode-change events so the state flips
    // immediately on enter/exit; falls back to click-time refresh if no
    // subscription is wired.
    // v0.1.95: the Replay flow is its own modal, so close the game menu (whose
    // full-screen backdrop would otherwise sit over the replay dialog + timeline).
    const handler = (): void => {
      if (bridge.isReplayMode?.()) {
        return;
      }
      gameMenu.close();
      bridge.openReplayLoadDialog?.();
    };
    const refreshDisabled = (): void => {
      const unavailable = bridge.isReplayMode?.() ?? false;
      replayLoadButtonEl.disabled = false;
      replayLoadButtonEl.setAttribute('aria-disabled', String(unavailable));
    };
    replayLoadButtonEl.addEventListener('click', handler);
    refreshDisabled();
    const unsubscribe = bridge.subscribeReplayModeChange?.(refreshDisabled);
    teardownCallbacks.push(() => {
      replayLoadButtonEl.removeEventListener('click', handler);
      unsubscribe?.();
    });
  }

  // Selection panel: icons + details + queue + command buttons. Skips
  // re-render when the `selectionState` signature is unchanged.
  const selectionPanelHandle = createSelectionPanel(selectionPanel, {
    ...selectionPanelDepsFor(bridge, bridge.gatherPoint),
    getRenderState: () => bridge.getRenderState(),
  });
  teardownCallbacks.push(() => selectionPanelHandle.destroy());

  if (minimap) {
    const minimapInput = mountMinimapInput(minimap, {
      getRenderState: () => latestRenderState,
      centerCameraOnWorldPosition: (cellX, cellY) => {
        bridge.centerCameraOnWorldPosition(cellX, cellY);
      },
      issueContextCommand: (cellX, cellY, queue) => bridge.issueContextCommand(cellX, cellY, queue),
    });
    teardownCallbacks.push(() => { minimapInput.dispose(); });
  }

  let rafHandle: number | null = null;
  let isDestroyed = false;
  function update(nowMs: number): void {
    // Iter-3 V3-11 follow-up: re-entrant safety. If destroy() fires
    // mid-tick (test teardown / HMR), the next scheduled RAF has
    // already been cancelled but the in-flight `update()` body would
    // still re-schedule. Skip work + skip re-schedule when destroyed.
    if (isDestroyed) {
      return;
    }
    const hudState = bridge.getHudState();
    const renderState = bridge.getRenderState();
    const freshProjection = renderState !== latestRenderState;
    latestRenderState = renderState;
    const selectionState = bridge.getSelectionState();
    const cameraState = bridge.getCameraState();
    rallyFlag.update(selectionState.rallyPoint, cameraState, renderState.entities);

    for (const value of [food, wood, gold, stone]) {
      if (!value) continue;
      const kind = value.dataset.hud as 'food' | 'wood' | 'gold' | 'stone';
      const amount = String(hudState.playerResources[kind]);
      const label = `${kind[0].toUpperCase()}${kind.slice(1)} stockpile: ${amount}`;
      writeText(value, amount);
      writeAttribute(value, 'aria-label', label);
      writeData(value, 'tooltip', label);
    }
    for (const workers of resourceWorkers) {
      const kind = workers.dataset.resourceWorkers as 'food' | 'wood' | 'gold' | 'stone';
      const count = hudState.resourceWorkers[kind];
      writeText(workers.querySelector('[data-resource-worker-count]')!, String(count));
      const label = `${kind[0].toUpperCase()}${kind.slice(1)} workers: ${count}`;
      writeAttribute(workers, 'aria-label', label);
      writeData(workers, 'tooltip', `${label}. Includes gathering, drop-off, and former gathering occupation while walking; fishing ships work food and active trade units work gold.`);
    }
    if (age) writeText(age, formatAgeName(hudState.currentAge));
    if (pop) writeText(pop, `${hudState.population.current}/${hudState.population.cap}`);
    updateClock(hudState.tick, hudState.fpsTarget, bridge.isPlayerPaused?.() ?? false);

    postGameSummary.update(hudState, bridge.isReplayMode?.());

    if (countdownChip && countdownLabel && countdownValue) {
      // Slice 8: surface the human player's active countdown (Wonder or
      // Relic) in the top bar so the player sees the timer drop live. The
      // view (countdownChip.ts) picks the kind, states the time and the years
      // the same ticks are, and writes the tooltip.
      const chip = countdownChipView(hudState.matchState, hudState.fpsTarget);
      if (!chip.active) {
        // v0.1.95: reserve the slot (keep its box) so the countdown appearing
        // never reflows the bar — toggle content visibility via the attribute,
        // not `hidden` (display:none, which would remove the box).
        writeData(countdownChip, 'hudCountdownActive', 'false');
      } else {
        writeData(countdownChip, 'hudCountdownActive', 'true');
        writeData(countdownChip, 'hudCountdownYears', String(chip.yearsLeft));
        writeData(countdownChip, 'tooltip', chip.tooltip);
        writeText(countdownLabel, chip.label);
        writeText(countdownValue, chip.value);
      }
    }
    selectionPanelHandle.update(selectionState, hudState.playerResources);

    // Slice 11: the refusals the bridge collected since the last frame, each a
    // toast in the words the player reads (work 148 M3).
    showCommandRejections(bridge, showToast);

    // A load or replay seek may replace a projection at the same tick,
    // owner and camera. Between ticks the bridge reuses its projection.
    const contentSignature = minimapContentSignature(renderState);
    const cameraSignature = minimapCameraSignature(cameraState, minimap);
    if (
      minimap
      && (freshProjection || contentSignature !== lastMinimapContentSignature
        || cameraSignature !== lastMinimapCameraSignature)
    ) {
      drawMinimap(minimap, renderState, cameraState);
      lastMinimapContentSignature = contentSignature;
      lastMinimapCameraSignature = cameraSignature;
    }

    debugOverlayController.render(
      hudState,
      selectionState,
      latestRenderState,
      bridge.getDebugSnapshot,
      nowMs,
    );

    rafHandle = requestAnimationFrame(update);
  }

  rafHandle = requestAnimationFrame(update);

  return {
    getDebugOverlayMode: debugOverlayController.getMode,
    cycleDebugOverlayMode: debugOverlayController.cycleMode,
    isMatchResultOpen: postGameSummary.isOpen,
    dismissMatchResult: postGameSummary.dismiss,
    toggleGameMenu: gameMenu.toggle,
    isGameMenuOpen: gameMenu.isOpen,
    closeGameMenu: gameMenu.close,
    toastHandle,
    refreshSelectionPanel() {
      // Forced: a key acts on the card of the selection now, even while the
      // mouse holds a press in the panel (work 146 M2, review round 1).
      if (!isDestroyed) selectionPanelHandle.update(bridge.getSelectionState(), bridge.getHudState().playerResources, { force: true });
    },
    destroy() {
      if (isDestroyed) {
        return;
      }
      isDestroyed = true;
      if (rafHandle !== null) {
        cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
      // Walk teardown in reverse so later-registered callbacks see the
      // earlier ones still alive (matches LIFO destructor convention).
      for (let i = teardownCallbacks.length - 1; i >= 0; i -= 1) {
        try {
          teardownCallbacks[i]();
        } catch (error) {
          // Don't let one teardown's error block the others. Tests
          // may capture a stale element ref or similar; surface it
          // as a console warning rather than throw.
          console.warn('[hud] teardown callback failed:', error);
        }
      }
      teardownCallbacks.length = 0;
    },
  };
}
