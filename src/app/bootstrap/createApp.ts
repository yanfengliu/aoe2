import { createSimulationBridge, type SimulationBridge } from '../../game/simulation/createSimulationBridge';
import type { SaveBlob } from '../../game/simulation/saveSchema';
import { AoeVoxelGameView } from '../AoeVoxelGameView';
import { createHudController, type HudController } from '../../ui/hud/createHudController';
import { installBrowserTestApi } from './browserTestApi';
import { parseDisableAiParam } from './disableAiParam';
import { parseCivParam } from './civParam';
import { parsePlayersParam } from './playersParam';
import { parseTeamsParam } from './teamsParam';
import { parseDifficultyParam } from './difficultyParam';
import {
  parsePopCapParam,
  parseResourcesParam,
  parseSpeedParam,
  parseVictoryParam,
} from './matchOptionParams';
import { createLiveClock } from './liveClock';
import { createHotkeyRegistry } from '../../game/control/HotkeyRegistry';
import { createRecordingService, type RecordingService } from '../../game/recording/RecordingService';
import {
  createAnnotationController,
  type AnnotationController,
} from '../../game/recording/AnnotationController';
import { createAnnotationForm, type AnnotationFormView } from '../../ui/annotation/AnnotationForm';
import { createMarkerListPanel, type MarkerListPanel } from '../../ui/annotation/MarkerListPanel';
import { createReplayController } from '../../game/replay/ReplayController';
import { createTimelinePanel } from '../../game/replay/TimelinePanel';
import { createIdleVillagerBell } from '../../ui/hud/idleVillagerBell';
import { showGameSpeed } from '../../ui/hud/gameSpeedReadout';
import { mountReferencePanels } from './referencePanels';
import { registerEscapeLayerHotkey } from './escapeLayers';
import { registerDePlayHotkeys } from './dePlayHotkeys';
import { registerCommandCardHotkeys } from './commandCardHotkeys';
import { registerSelectionRecallHotkeys } from './selectionRecallHotkeys';
import { mountGameAudio, WORLD_LOADED_EVENT } from '../../audio/mountGameAudio';
import { registerReplayHotkeys } from '../../game/replay/ReplayHotkeys';
import { replaceLiveBridgeAfterReplayExit } from './replaceBridgeForLoad';
import { gateAnnotationHotkeyOnReplayMode } from './replayAnnotationGate';
import { createMarkerReplayRequests } from '../../game/replay/loadPriorSession';
import { createReplayLoadDialog } from '../../ui/replay/replayLoadDialog';
import { mountEngineHaltSurface } from './engineHaltSurface';

interface AnnotationStack {
  recording: RecordingService;
  annotationController: AnnotationController;
  markerListPanel: MarkerListPanel;
  form: AnnotationFormView;
  unsubscribePersistenceError: () => void;
  dispose(): Promise<void>;
}

// Spec 2 (annotation-ui v0.1.5) AO-12: createApp is async because
// RecordingService.start() awaits IDB connection. main.ts awaits this
// before mounting the game view; on rejection, main.ts catches and renders a
// fatal error message in document.body.
export async function createApp(): Promise<AoeVoxelGameView> {
  const gameRoot = document.getElementById('game-root');
  const hudRoot = document.getElementById('hud-root');

  if (!gameRoot || !hudRoot) {
    throw new Error('Expected #game-root and #hud-root to exist.');
  }

  // Iter-3 V3-22: distinguish "param absent" (use DEFAULT_SEED) from
  // "param explicitly empty / whitespace" (warn + still fall through).
  const rawSeed = new URL(window.location.href).searchParams.get('seed');
  const trimmedSeed = rawSeed?.trim() ?? '';
  if (rawSeed !== null && trimmedSeed === '') {
    console.warn('[aoe2] ?seed= URL parameter was empty; falling back to DEFAULT_SEED.');
  }
  const seed = trimmedSeed === '' ? undefined : trimmedSeed;

  // LLM-agent harness: ?disableAi=2,3 disables the in-game AI for those
  // owners so an external agent can drive them via dispatchAgentCommand.
  // Owner 1 is the human slot — rejected (passing it would leave nobody
  // to attack). Comma-separated; unparseable tokens warn and skip.
  const disableAiForOwners = parseDisableAiParam(window.location.href);

  // Civ selection: ?civ=<name> sets the human player's civilization so its
  // bonuses (Britons sheep, Franks knights, Goths infantry, Aztecs speed, …)
  // are felt in a real game. Unknown/absent → the default (Britons).
  const civilizationsByOwner = parseCivParam(window.location.href);

  // Player count: ?players=3 opens a three-player skirmish. §2.2 puts "AI
  // opponents" in scope, so a 1v1 is the default rather than the only shape.
  const playerCount = parsePlayersParam(window.location.href);

  // Teams: ?teams=1,1,2 puts owners 1 and 2 on a side against owner 3. §2.2
  // puts "optional AI allies" in scope; without this every match is a
  // free-for-all, which is also what an unusable value falls back to.
  const teamsByOwner = parseTeamsParam(window.location.href, playerCount ?? 2);

  // AI difficulty: ?difficulty=easy|standard|hard (§4.6) for every AI seat.
  const difficulty = parseDifficultyParam(window.location.href);

  // Match options (§4.1/§4.3/§4.5): victory set, resource preset, game speed.
  const victory = parseVictoryParam(window.location.href);
  const resourcePreset = parseResourcesParam(window.location.href);
  const simulationSpeedMultiplier = parseSpeedParam(window.location.href);
  const populationCap = parsePopCapParam(window.location.href);

  // FU5: bridge reference is mutable so HUD Load can swap in a
  // rehydrated simulation. AO-12 adds bridgeRef indirection so consumers
  // (PauseControl, AnnotationController, MarkerListPanel) continue to
  // resolve the live bridge after a swap.
  let bridge: SimulationBridge = createSimulationBridge(seed, {
    disableAiForOwners: disableAiForOwners.size > 0 ? disableAiForOwners : undefined,
    civilizationsByOwner: civilizationsByOwner.size > 0 ? civilizationsByOwner : undefined,
    playerCount,
    difficulty,
    victory,
    resourcePreset,
    populationCap,
    teamsByOwner: teamsByOwner.size > 0 ? teamsByOwner : undefined,
  });
  const bridgeRef = (): SimulationBridge => bridge;

  let view: AoeVoxelGameView;
  let hudController: HudController;
  let stack: AnnotationStack | undefined;
  let replayLoadDialog: ReturnType<typeof createReplayLoadDialog>;
  const markerReplay = createMarkerReplayRequests();
  const liveClock = createLiveClock(bridgeRef, isLive);
  const hotkeyRegistry = createHotkeyRegistry();
  const replayController = createReplayController({
    bridgeCell: {
      current: () => bridge,
      replace: (nextBridge) => {
        view.setBridge(nextBridge);
        bridge = nextBridge;
      },
    },
    isLivePaused: () => liveClock.isPaused() || liveClock.testPauses.has(bridge),
  });
  function isLive(): boolean {
    return replayController.mode === 'live';
  }

  // Spec 2 AO-12 single-flight cell — closure-scoped per design-5 review.
  let _pendingRebuild: Promise<AnnotationStack> | null = null;

  async function rebuildAnnotationStack(
    prior?: AnnotationStack,
  ): Promise<AnnotationStack> {
    if (prior) {
      try {
        await prior.dispose();
      } catch (err) {
        // Best-effort: log + toast and continue with construction so the
        // user keeps an annotation surface (impl-1 review fix). The
        // disabled-mirror flag prevents toast spam from the underlying
        // mirror failure.
        console.error('[aoe2] prior annotation-stack dispose failed', err);
        try {
          hudController?.toastHandle.showToast(
            `recording cleanup failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        } catch { /* HUD may not be ready yet */ }
      }
    }
    const recording = createRecordingService({ world: bridgeRef().world });
    // FR-1 fix (Codex MAJOR): register the persistence-error listener
    // BEFORE start() so any error fired during start (e.g., synchronous
    // indexedDB.open failure in Safari private mode) is captured.
    const unsubscribePersistenceError = recording.onPersistenceError((err) => {
      hudController.toastHandle.showToast(`recording: ${err.message}`);
    });
    let form: AnnotationFormView | null = null;
    let annotationController: AnnotationController | null = null;
    let markerListPanel: MarkerListPanel | null = null;
    try {
      await recording.start();
      form = createAnnotationForm();
      form.mount(hudRoot!);
      annotationController = createAnnotationController({
        recording,
        pauseControl: liveClock.annotation,
        form,
        worldRef: () => bridgeRef().world,
        selection: { getSelectedEntityRefs: () => bridgeRef().getSelectedEntityRefs() },
        captureDataUrlRef: () => view.getWorldCapture().dataUrl,
        toast: hudController.toastHandle,
      });
      markerListPanel = createMarkerListPanel({
        recording,
        pauseControl: liveClock.player,
        toast: hudController.toastHandle,
        bridge: {
          panCameraTo: (target) => view.panCameraTo(target),
          select: (refs) => bridgeRef().select(refs),
        },
        worldRef: () => bridgeRef().world,
        replay: {
          mode: () => replayController.mode,
          bundle: () => replayController.bundle,
          jumpToMarker: (markerId) => replayController.jumpToMarker(markerId),
          onModeChange: (listener) => replayController.onModeChange(listener),
        },
        onReplayPriorSession: async (sessionId: string) => {
          if (liveClock.isLoading() || recording !== stack?.recording) return;
          replayLoadDialog.close();
          await markerReplay.open({ replayController, recording }, sessionId);
        },
      });
      markerListPanel.mount(hudRoot!);
    } catch (error) {
      unsubscribePersistenceError();
      annotationController?.dispose();
      markerListPanel?.dispose();
      form?.dispose();
      try { await recording.stop(); } catch { /* preserve the startup failure */ }
      throw error;
    }
    return {
      recording,
      annotationController,
      markerListPanel,
      form,
      unsubscribePersistenceError,
      async dispose() {
        markerReplay.cancel();
        liveClock.annotation.resume();
        unsubscribePersistenceError();
        annotationController.dispose();
        markerListPanel.dispose();
        form.dispose();
        await recording.stop();
      },
    };
  }

  // Single-flight rebuild: every concurrent rebuild observes the prior
  // fully-disposed stack and serializes via the _pendingRebuild chain.
  function chainRebuild(prior: Promise<AnnotationStack> | undefined): Promise<AnnotationStack> {
    const next = (async () => {
      const resolved = prior === undefined ? undefined : await prior.catch(() => undefined);
      return rebuildAnnotationStack(resolved);
    })();
    _pendingRebuild = next;
    return next;
  }

  async function handleLoadGame(blob: SaveBlob): Promise<void> {
    const next = replaceLiveBridgeAfterReplayExit({
      replayController,
      createBridge: () => createSimulationBridge(seed, { savedGame: blob }),
      replaceBridge: (nextBridge) => {
        markerReplay.cancel();
        replayLoadDialog.close();
        view.setBridge(nextBridge);
        bridge = nextBridge;
        liveClock.holdForRecording(nextBridge);
        // A menu opened over a replay didn't own the live clock. Loading
        // exits replay but leaves that menu up until the user resumes.
        if (hudController.isGameMenuOpen()) liveClock.menu.pause();
      },
    });
    try {
      hudController.toastHandle.clear();
      hudRoot!.dispatchEvent(new Event(WORLD_LOADED_EVENT));
      // The new world must not spend a pending order while the old recording
      // flushes, even if the user dismisses the menu during that await.
      stack = await chainRebuild(_pendingRebuild ?? undefined);
    } finally {
      liveClock.recordingReady(next);
    }
  }

  function openReplayLoadDialog() {
    if (liveClock.isLoading()) return;
    markerReplay.cancel();
    void replayLoadDialog.open();
  }

  try {
    view = new AoeVoxelGameView({ host: gameRoot, bridge, simulationSpeedMultiplier });
  } catch (error) {
    hotkeyRegistry.dispose();
    throw error;
  }
  const cleanupCallbacks: Array<() => void | Promise<void>> = [
    () => hotkeyRegistry.dispose(),
  ];
  let cleanupPromise: Promise<void> | null = null;
  const cleanupStartupResources = (): Promise<void> => {
    cleanupPromise ??= (async () => {
      for (const cleanup of [...cleanupCallbacks].reverse()) {
        try {
          await cleanup();
        } catch (error) {
          console.error('[aoe2] startup resource cleanup failed', error);
        }
      }
      cleanupCallbacks.length = 0;
    })();
    return cleanupPromise;
  };
  view.onDestroy(() => {
    void cleanupStartupResources();
  });

  try {

  hudController = createHudController(hudRoot, {
    getHudState: () => bridge.getHudState(),
    getRenderState: () => bridge.getRenderState(),
    getEconomyState: () => bridge.getEconomyState(),
    getSelectionState: () => bridge.getSelectionState(),
    getCameraState: () => view.getCameraState(),
    centerCameraOnWorldPosition: (x, y) => view.centerCameraOnWorldPosition(x, y),
    // Right-click cancels an aimed flag or landing and replaces a military order.
    issueContextCommand: (cellX, cellY, queue) => {
      const order = view.armedGroundOrder();
      view.cancelGroundOrder();
      return order !== 'gather-point' && order !== 'unload' && bridgeRef().issueContextCommand(cellX, cellY, false, queue);
    },
    getSelectedEntityRefs: () => bridgeRef().getSelectedEntityRefs(),
    select: (refs) => { bridgeRef().select(refs); },
    getEntityHealth: (id) => bridgeRef().getEntityHealth(id),
    getPopulationState: (playerId) => bridgeRef().getPopulationState(playerId),
    gatherPoint: {
      active: selection => view.armedGroundOrder(selection) === 'gather-point',
      press: id => view.pressFlag(id),
    },
    unitOrders: { active: selection => view.armedGroundOrder(selection), press: order => view.pressUnitOrder(order) },
    issueDropOffResources: () => bridge.issueDropOffResources(),
    issueDropRelic: () => { view.cancelGroundOrder(); return bridgeRef().issueDropRelic(); },
    issueSeekShelter: () => bridge.issueSeekShelter(),
    issueAction: (actionType, release) => bridge.issueAction(actionType, release),
    setSelectionStance: (stance) => bridge.setSelectionStance(stance),
    setSelectionFormation: (formation: import('../../game/simulation/unitFormation').UnitFormation) =>
      bridge.setSelectionFormation(formation),
    queueTrainUnit: (type, batch) => bridge.queueTrainUnit(type, batch),
    queueResearch: (technologyType) => bridge.queueResearch(technologyType),
    issueMarketAction: (actionType) => bridge.issueMarketAction(actionType),
    sendTribute: (toPlayerId, resource, amount) => bridge.sendTribute(toPlayerId, resource, amount),
    listTributeTargets: () => bridge.listTributeTargets(),
    humanTributeFeeRate: () => bridge.humanTributeFeeRate(),
    beginBuildingPlacement: (buildingType) => bridge.beginBuildingPlacement(buildingType),
    consumeCommandRejection: () => bridge.consumeCommandRejection(),
    getDebugSnapshot: (focus) => bridge.getDebugSnapshot(focus),
    getDebugPerformance: () => ({
      timing: view.getFrameTiming(),
      renderer: view.getWorldRendererState(),
      replay: replayController.mode === 'replay'
        ? { playing: replayController.isPlaying(), fogOwner: replayController.fogOwner } : null,
    }),
    saveGame: () => bridge.saveGame(),
    loadGame: handleLoadGame,
    isReplayMode: () => replayController.mode === 'replay',
    subscribeReplayModeChange: (listener) => replayController.onModeChange(() => listener()),
    openReplayLoadDialog,
    // v0.1.95: game-menu wiring. Pause the sim while the menu overlays it; Restart
    // reloads the same scenario. Quit drops the URL params — and a bare URL is
    // exactly what shouldShowSetupScreen accepts, so since v0.3.79 Quit lands
    // on the match setup screen (setupScreen.test.ts pins the composition).
    setPaused: (paused: boolean) => paused ? liveClock.menu.pause() : liveClock.menu.resume(),
    isPaused: liveClock.menu.isPaused,
    isPlayerPaused: () => isLive() && liveClock.player.isPaused(),
    onRestart: () => { window.location.reload(); },
    onQuit: () => { window.location.href = window.location.origin + window.location.pathname; },
  });
  cleanupCallbacks.push(() => hudController.destroy());
  const timelinePanel = createTimelinePanel({ controller: replayController });
  timelinePanel.mount(hudRoot);
  cleanupCallbacks.push(() => timelinePanel.dispose());
  replayLoadDialog = createReplayLoadDialog({
    host: hudRoot,
    replayController,
    recording: {
      // Lazily resolve through the live `stack` so the dialog always
      // reads the current annotation stack's recording surface
      // (handleLoadGame replaces stack on save/load).
      bundle: () => stack?.recording.bundle() ?? null,
      listPriorSessions: () => stack ? stack.recording.listPriorSessions() : Promise.resolve([]),
      loadPriorSessionBundle: (sessionId: string) => {
        if (!stack) return Promise.reject(new Error('recording not ready'));
        return stack.recording.loadPriorSessionBundle(sessionId);
      },
    },
    toast: hudController.toastHandle,
  });
  cleanupCallbacks.push(() => replayLoadDialog.dispose());

  // Initial annotation stack. handleLoadGame replaces this cell on bridge swap.
  stack = await chainRebuild(undefined);
  cleanupCallbacks.push(async () => {
    if (stack) await stack.dispose();
  });

  // Hotkey closures resolve `stack` at call time, so handleLoadGame's
  // reassignment is observed automatically (Alt+M after load fires the
  // new stack's controller).
  hotkeyRegistry.register(
    { key: 'm', alt: true },
    gateAnnotationHotkeyOnReplayMode(replayController, () => stack?.annotationController.onHotkey()),
  );
  hotkeyRegistry.register({ key: 'l', alt: true }, () => {
    if (hudController.isGameMenuOpen() || replayLoadDialog.isOpen() || stack?.form.isOpen()) return;
    stack?.markerListPanel.toggleVisibility();
  });
  // Audio cues (v0.3.109): horn, age-up fanfare, match stings, mute toggle.
  const gameAudio = mountGameAudio(bridgeRef, hudRoot, (text, hitTick) => hudController.toastHandle.showToast(text, { kind: 'alert', hitTick }), replayController);
  // The look-it-up panels: technology tree on F1, civilizations on F4. Both
  // live in `referencePanels.ts` — see its header for why they are one role.
  const referencePanels = mountReferencePanels({
    hudRoot,
    hotkeyRegistry,
    getCivilization: () => bridgeRef().getPlayerCivilization(1),
  });
  cleanupCallbacks.push(() => referencePanels.dispose());
  cleanupCallbacks.push(() => gameAudio.dispose());
  const cardsEnabled = () => isLive() && !hudController.isGameMenuOpen() && !hudController.isMatchResultOpen()
    && !replayLoadDialog.isOpen() && !referencePanels.isAnyOpen() && !stack?.form.isOpen();
  // Set Gather Point on Self (19161). Use the same recorded order as a
  // click on the producer. A pending T cursor must not outlive this order.
  hotkeyRegistry.register({ key: 't', alt: true }, () => {
    if (!cardsEnabled()) return;
    const game = bridgeRef();
    const selection = game.getSelectionState();
    if (selection.rallyPoint === undefined || selection.selectedEntityId === null) return;
    view.cancelGroundOrder();
    game.issueContextCommandAtEntity(selection.selectedEntityId);
    hudController.refreshSelectionPanel();
  });
  cleanupCallbacks.push(registerCommandCardHotkeys({ hotkeyRegistry, bridgeRef, hudRoot, cardsEnabled,
    syncSelectionPanel: () => hudController.refreshSelectionPanel() }));
  const selectIdleVillagers = registerSelectionRecallHotkeys(hotkeyRegistry, bridgeRef, view, cardsEnabled);
  const idleBell = createIdleVillagerBell({
    countIdleVillagers: () => bridge.countIdleVillagers(),
    select: selectIdleVillagers,
  });
  idleBell.mount(hudRoot);
  cleanupCallbacks.push(() => idleBell.dispose());
  const showSpeed = (): void => showGameSpeed(hudRoot, view.getSimulationSpeed(), replayController.mode === 'replay');
  showSpeed();
  cleanupCallbacks.push(replayController.onModeChange(() => {
    hudController.toastHandle.clear();
    showSpeed();
  }));
  registerDePlayHotkeys({
    hotkeyRegistry, view, pauseControl: liveClock.player, replayController, bridgeRef,
    getLastHomeAttackPosition: () => gameAudio.getLastHomeAttackPosition(),
    onSpeedChange: showSpeed,
  });
  // v0.1.95 / v0.3.223: Esc backs out of whatever is ON TOP, and opens the
  // in-game menu only when nothing is. The stack, its order and the reasoning
  // all live in `escapeLayers.ts`.
  registerEscapeLayerHotkey({
    hotkeyRegistry, hudController, referencePanels, replayController, getBridge: bridgeRef, view,
  });
  const replayHotkeys = registerReplayHotkeys({
    hotkeys: hotkeyRegistry,
    controller: replayController,
    panel: timelinePanel,
  });
  cleanupCallbacks.push(() => replayHotkeys.dispose());

  const disposeBrowserTestApi = installBrowserTestApi(window, () => bridge, view, {
    testPauses: liveClock.testPauses,
    isPaused: () => replayController.mode === 'replay' ? !replayController.isPlaying() : liveClock.isPaused(),
    replay: {
      getReplayMode: () => replayController.mode,
      getReplayCurrentTick: () => replayController.currentTick,
      openReplayLoadDialog,
      // Deferred follow-up (v0.1.15): rolls a save+load round-trip so
      // the live recorder closes its current session (becoming a prior
      // session in IDB) and starts a fresh one. After this resolves,
      // the dialog's Prior tab will list at least one row sourced from
      // the just-closed session — provided the caller drove enough
      // ticks beforehand for the recorder to have captured commands.
      seedPriorSession: async () => {
        const blob = bridge.saveGame();
        await handleLoadGame(blob);
      },
    },
    // LLM-agent harness (Phase 1.B): test API resolves the live recording
    // service for getRecorderBundle.
    getRecording: () => stack?.recording ?? (() => { throw new Error('recording not initialized'); })(),
  });
  cleanupCallbacks.push(disposeBrowserTestApi);
  // A stopped match must say so — see engineHaltSurface.ts for both sources.
  const engineHaltSurface = mountEngineHaltSurface({
    hudRoot, view, getEngineHalted: () => bridgeRef().getHudState().engineHalted,
  });
  cleanupCallbacks.push(() => engineHaltSurface.dispose());
  // Install the automation seam before the first simulation frame. This lets
  // deterministic browser harnesses pause immediately without accumulating
  // hidden startup time while recording and HUD services initialize.
  view.start();

  return view;
  } catch (error) {
    view.destroy();
    await cleanupStartupResources();
    throw error;
  }
}
