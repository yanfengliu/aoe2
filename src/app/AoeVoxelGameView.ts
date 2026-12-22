import { FrameTimings } from './frameTimings';
import { ArmedGroundOrder } from './armedGroundOrder';
import { replacePresentedBridge } from './replacePresentedBridge';
import { isCameraKey, isEditableTarget, placementGhostCell } from './voxelGameViewHelpers';
import type { EntityRef, Position } from 'civ-engine';
import type { ThreeCaptureResult } from 'voxel/three';

import { createVoxelCameraController, type VoxelCameraController } from '../input/voxelCameraController';
import { createVoxelPointerInputController, type VoxelPointerInputController } from '../input/voxelPointerInputController';
import { createVoxelSelectionController, type VoxelSelectionController } from '../input/voxelSelectionController';
import { architectureStyleFor } from '../game/simulation/architectureStyles';
import { HUMAN_PLAYER_ID } from '../game/simulation/prototypeScenario';
import type { SimulationBridge } from '../game/simulation/createSimulationBridge';
import type { ProjectedEntityView, SelectionState } from '../game/simulation/types';
import { worldToIso } from '../rendering/isometricProjection';
import { AoeVoxelWorldRenderer, type AoeVoxelRendererState, type PresentedVoxelPartMatrix } from '../rendering/voxel/AoeVoxelWorldRenderer';
import {
  createAoeVoxelPresentationCoordinator,
  type AoeVoxelPresentationCoordinator,
} from '../rendering/voxel/AoeVoxelPresentationCoordinator';
import type { AoeUnitMotionHistory } from '../rendering/voxel/aoeVoxelUnitAnimation';
import type { OccludedUnitState } from '../rendering/voxel/aoeVoxelOcclusionSilhouettes';
import type {
  BuildingVisualState,
  CameraState,
  DisplayedEntityState,
  EntityHealthBarState,
  PlacementPreviewViewState,
  PlacementPreviewVisualState,
  SelectionBoxState,
} from '../rendering/viewTypes';
import { frameSimulationDelta } from '../game/visibleSimulationTiming';
import { stepGameSpeed } from '../game/simulation/matchOptions';
import { createFrameHaltState, type FrameHalt } from './frameHaltState';

export interface AoeVoxelGameViewOptions {
  readonly host: HTMLElement;
  readonly bridge: SimulationBridge;
  readonly pixelRatio?: number;
  /** §4.5 speed: multiplies the sim delta; presentation-only. */
  readonly simulationSpeedMultiplier?: number;
}

const MAX_CAMERA_FRAME_DELTA_MS = 100;

/** Browser host for AoE's single voxel world canvas. Simulation state stays
 *  authoritative; this class owns only disposable camera, input,
 *  presentation, animation-frame, and GPU resources. */
export class AoeVoxelGameView {
  private bridge: SimulationBridge;
  private readonly host: HTMLElement;
  private readonly renderer: AoeVoxelWorldRenderer;
  private readonly camera: VoxelCameraController;
  private readonly selection: VoxelSelectionController;
  private readonly pointer: VoxelPointerInputController;
  private readonly presentation: AoeVoxelPresentationCoordinator;
  private readonly pressedKeys = new Set<string>();
  private readonly destroyListeners = new Set<() => void>();
  private resizeObserver: ResizeObserver | null = null;
  private animationFrameId: number | null = null;
  private readonly timings = new FrameTimings();
  private lastFrameTimeMs: number | null = null;
  private booted = false;
  private disposed = false;
  private readonly frameHalt = createFrameHaltState();
  private simulationSpeedMultiplier: number;

  constructor(options: AoeVoxelGameViewOptions) {
    this.simulationSpeedMultiplier = options.simulationSpeedMultiplier ?? 1;
    this.host = options.host;
    this.bridge = options.bridge;
    const size = this.hostSize();
    let rendererToDispose: AoeVoxelWorldRenderer | null = null;
    let pointerToDispose: VoxelPointerInputController | null = null;
    let globalListenersInstalled = false;
    try {
      this.renderer = new AoeVoxelWorldRenderer({
        host: this.host,
        width: size.width,
        height: size.height,
        pixelRatio: options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2),
      });
      rendererToDispose = this.renderer;

      this.camera = createVoxelCameraController({
      canvas: this.renderer.canvas,
      mapWidth: this.bridge.getMapSize().width,
      mapHeight: this.bridge.getMapSize().height,
      getPressedKeys: () => this.pressedKeys,
      getPointerState: () => this.pointer?.getPointerState()
        ?? { x: 0, y: 0, hasMoved: false, isDown: false },
      isDragSelecting: () => this.pointer?.isDragSelecting() ?? false,
      isMiddleDragging: () => this.pointer?.isMiddleDragging() ?? false,
    });
      this.camera.resize(size.width, size.height);
      this.camera.setZoom(this.camera.initialZoom);

      this.selection = createVoxelSelectionController({
      isActive: () => this.booted && !this.disposed,
      getBridge: () => this.bridge,
      getDisplayedEntities: () => this.presentation?.displayedEntities() ?? [],
      getVoxelHitEntities: (...args) => this.renderer.findPresentedEntitiesAtIsoPoint(...args),
      getViewIsoBounds: () => this.viewIsoBounds(),
      getDrawnPolygons: (ids) => this.renderer.presentedHitPolygons(ids),
    });
      this.pointer = createVoxelPointerInputController({
      canvas: this.renderer.canvas,
      getBridge: () => this.bridge,
      getCameraController: () => this.camera,
      getDisplayedEntities: () => this.presentation?.displayedEntities() ?? [],
      // Full pass-through, BOTH of them: v0.3.102 fixed the context-command
      // wrapper and left this one two-armed, so a selecting click re-derived the
      // iso pick from flat ground and hit a villager in front of the Town Centre
      // only when its idle animation had the body there (2026-09-11).
      selectEntityAtWorldPosition: (x, y, isoX, isoY, pointerTimeMs, modifiers) =>
        this.selectEntityAtWorldPosition(x, y, isoX, isoY, pointerTimeMs, modifiers),
      issueContextCommandAtWorldPosition: (x, y, isoX, isoY, garrison, forceAttack, queueMove) =>
        this.issueContextCommandAtWorldPosition(x, y, isoX, isoY, garrison, forceAttack, queueMove),
      clearRecentSelectionClicks: () => this.selection.clearRecentSelectionClicks(),
      // M6 control: attack-move arming lives on the view so the R, Q and T keys and
      // the pointer share one piece of state.
      armedGroundOrder: () => this.armedGroundOrder(),
      disarmGroundOrder: () => { this.groundOrder.disarm(); },
      // `worldCellAt` can hand back a fractional cell, and the engine rejects
      // non-integer grid coordinates outright — floor before ordering.
      issueAttackMoveCommand: (cellX, cellY) =>
        this.bridge?.issueAttackMoveCommand(Math.floor(cellX), Math.floor(cellY)) ?? false,
      issuePatrolCommand: (cellX, cellY) =>
        this.bridge?.issuePatrolCommand(Math.floor(cellX), Math.floor(cellY)) ?? false,
      issueAttackGroundCommand: (cellX, cellY) =>
        this.bridge?.issueAttackGroundCommand(Math.floor(cellX), Math.floor(cellY)) ?? false,
      });
      pointerToDispose = this.pointer;
      this.presentation = createAoeVoxelPresentationCoordinator({
      needsSnapshot: () => this.renderer.needsSnapshot,
      getBridge: () => this.bridge,
      isActive: () => this.booted && !this.disposed,
      getPlacementPreviewState: () => this.getPlacementPreviewState(),
      getSelectionBoxState: () => this.getSelectionBoxState(),
      centerCameraOnWorldPosition: (x, y) => this.camera.centerOnWorldPosition(x, y),
      present: (entities, displayTimeMs, overlays) => this.renderer.present(entities, displayTimeMs, overlays),
      });
      this.installGlobalListeners();
      globalListenersInstalled = true;
      this.resizeObserver = typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(this.handleResize);
      this.resizeObserver?.observe(this.host);

      this.booted = true;
      this.presentation.syncFromBridge(true);
      this.renderer.frame(this.camera.getState(), 0);
    } catch (error) {
      this.booted = false;
      this.resizeObserver?.disconnect();
      if (globalListenersInstalled) this.removeGlobalListeners();
      pointerToDispose?.dispose();
      rendererToDispose?.dispose();
      throw error;
    }
  }

  isBooted(): boolean {
    return this.booted && !this.disposed;
  }

  /** Non-null once a frame has thrown: the simulation has stopped for good.
   *  `onFrameHalt` fires once when that happens (immediately if it already
   *  has) — `engineHaltSurface.ts` uses it to tell the player. */
  getFrameHalt(): FrameHalt | null { return this.frameHalt.current(); }
  onFrameHalt(listener: (halt: FrameHalt) => void): () => void {
    return this.frameHalt.subscribe(listener);
  }

  start(): void {
    this.assertActive();
    if (this.animationFrameId !== null) return;
    this.lastFrameTimeMs = null;
    this.animationFrameId = window.requestAnimationFrame(this.frame);
  }

  setBridge(bridge: SimulationBridge): void {
    this.assertActive();
    replacePresentedBridge(bridge, {
      current: () => this.bridge,
      assign: (next) => { this.bridge = next; },
      presentation: this.presentation,
      renderer: this.renderer,
      sync: () => this.syncFromBridge(true),
    });
    const { width, height } = bridge.getMapSize();
    this.camera.setMapSize(width, height);
    this.groundOrder.disarm();
    this.pointer.reset();
    this.camera.resetEdgePanState();
    this.selection.clearRecentSelectionClicks();
  }

  syncFromBridge(force = false, finishedMs = 0): void {
    if (!this.isBooted()) return;
    this.presentation.syncFromBridge(force, finishedMs);
  }

  getCameraState(): CameraState | null {
    if (!this.isBooted()) return null;
    this.handleResize();
    return this.camera.getState();
  }

  getWorldRendererState(): AoeVoxelRendererState { return this.renderer.state(); }
  requestWorldFrame(): void { this.renderer.requestFrame(); }
  getFrameTiming() { return this.timings.read(); }

  /** One explicit test draw. Leave the real frame clock and input listeners alone. */
  drawTestFrame(ms: number, finished = false): void {
    this.assertActive();
    this.camera.update(performance.now(), ms);
    this.syncFromBridge(false, finished ? ms : 0);
    this.renderer.frame(this.camera.getState(), ms);
  }

  getWorldCanvasRect(): { x: number; y: number; width: number; height: number } {
    this.assertActive();
    const rect = this.renderer.canvas.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }

  inspectVoxelUnitMotion(identity: string): AoeUnitMotionHistory | null {
    return this.renderer.inspectUnitMotion(identity);
  }

  inspectPresentedVoxelPartMatrix(
    identity: string,
    partSuffix: string,
  ): PresentedVoxelPartMatrix | null {
    return this.renderer.inspectPresentedPartMatrix(identity, partSuffix);
  }

  getOccludedUnitStates(): readonly OccludedUnitState[] {
    return this.renderer.getOccludedUnitStates();
  }

  getWorldCapture(): ThreeCaptureResult {
    this.assertActive();
    this.renderer.frame(this.camera.getState(), 0);
    return this.renderer.captureWorld();
  }

  /** M6 control: see armedGroundOrder.ts. */
  private readonly groundOrder = new ArmedGroundOrder();

  /** In-match speed: one step of DE's four §4.5 speeds (numpad + and −). */
  adjustSpeed(direction: 1 | -1): number {
    return this.simulationSpeedMultiplier = stepGameSpeed(this.simulationSpeedMultiplier, direction);
  }
  getSimulationSpeed(): number { return this.simulationSpeedMultiplier; }
  /** Arm a ground order; the next left click spends it (the military card's R, Q and T keys). */
  pressUnitOrder(order: import('../game/simulation/types').UnitCardOrder): void {
    if (order !== 'stop') return this.groundOrder.arm(this.bridge, order);
    this.groundOrder.disarm();
    this.bridge.issueStop();
  }
  pressFlag(id: number): void { this.groundOrder.pressFlag(this.bridge, id); }
  cancelGroundOrder(): void { this.groundOrder.disarm(); }
  armedGroundOrder(selection?: SelectionState): ReturnType<ArmedGroundOrder['get']> {
    return this.groundOrder.get(this.bridge, selection);
  }

  centerCameraOnWorldPosition(worldX: number, worldY: number): void {
    this.camera.centerOnWorldPosition(worldX, worldY);
  }

  /** Zoom for a capture sweep; returns the zoom the camera's clamp accepted. */
  setCameraZoom(zoom: number): number {
    this.camera.setZoom(zoom);
    return this.camera.getState().zoom;
  }

  panCameraTo(target: EntityRef | Position): void {
    if ('id' in target && 'generation' in target) {
      const ref = target as EntityRef;
      if (!this.bridge.world.isCurrent(ref)) return;
      const position = this.bridge.world.getComponent<Position>(ref.id, 'position');
      if (position) this.camera.centerOnWorldPosition(position.x, position.y);
      return;
    }
    if ('x' in target && 'y' in target) {
      this.camera.centerOnWorldPosition(target.x, target.y);
    }
  }

  getScreenPointForCell(cellX: number, cellY: number): { x: number; y: number } | null {
    if (!this.isBooted()) return null;
    this.handleResize();
    return this.camera.getScreenPointForCell(cellX, cellY);
  }

  selectEntityAtWorldPosition(worldX: number, worldY: number, isoX?: number, isoY?: number, pointerTimeMs?: number, modifiers?: { shift: boolean; ctrl: boolean }): boolean {
    const iso = this.hitTestPoint(worldX, worldY, isoX, isoY);
    // Only the pointer passes a click time (without one, not half of a double-click) and Shift and Ctrl (work 146).
    return iso !== null && this.selection.selectEntityAtWorldPosition(worldX, worldY, iso.x, iso.y, pointerTimeMs, modifiers);
  }

  issueContextCommandAtWorldPosition(
    worldX: number, worldY: number, isoX?: number, isoY?: number,
    garrison = false, forceAttack = false, queueMove = false,
  ): boolean {
    const iso = this.hitTestPoint(worldX, worldY, isoX, isoY);
    return iso !== null && this.selection.issueContextCommandAtWorldPosition(worldX, worldY, iso.x, iso.y, garrison, forceAttack, queueMove);
  }

  /** What a left click here would choose from, front first. Selects nothing. */
  entitiesAtWorldPosition(worldX: number, worldY: number): ReturnType<VoxelSelectionController['entitiesAtWorldPosition']> {
    const iso = this.hitTestPoint(worldX, worldY);
    return iso === null ? [] : this.selection.entitiesAtWorldPosition(worldX, worldY, iso.x, iso.y);
  }

  // A click or a screen-wide shortcut may land between a new snapshot
  // and its first frame. Publish the hit regions only when needed.
  private hitsReady(): boolean {
    this.syncFromBridge();
    if (!this.renderer.isInteractionReady()) this.renderer.frame(this.camera.getState(), 0);
    return this.renderer.isInteractionReady();
  }
  private hitTestPoint(worldX: number, worldY: number, isoX?: number, isoY?: number): { x: number; y: number } | null {
    if (!this.hitsReady()) return null;
    return isoX !== undefined && isoY !== undefined ? { x: isoX, y: isoY } : worldToIso(worldX, worldY);
  }

  getSelectionBoxState(): SelectionBoxState | null { return this.pointer.getSelectionBoxState(); }

  getPlacementPreviewState(): PlacementPreviewViewState | null {
    if (!this.bridge.getSelectionState().placementMode) return null;
    // Where the ghost goes, and when there is none: placementGhostCell.
    const cell = placementGhostCell(
      this.pointer.getPointerState(),
      (screenX, screenY) => this.camera.screenToIso(screenX, screenY),
      this.bridge.getMapSize(),
    );
    if (cell === null) return null;
    const preview = this.bridge.getPlacementPreview(cell.cellX, cell.cellY);
    return preview ? {
      ...preview, architecture: architectureStyleFor(this.bridge.getPlayerCivilization(HUMAN_PLAYER_ID)),
    } : null;
  }

  getPlacementPreviewVisualState(): PlacementPreviewVisualState | null { return this.presentation.getPlacementPreviewVisualState(); }

  getBuildingVisualStates(): BuildingVisualState[] { return this.presentation.getBuildingVisualStates(); }

  getEntityHealthBarStates(): EntityHealthBarState[] { return this.presentation.getEntityHealthBarStates(); }

  filterUnitsOnScreen(ids: number[]): number[] { return this.hitsReady() ? this.selection.filterUnitsOnScreen(ids) : []; }
  getDisplayedEntities(): DisplayedEntityState[] { return this.presentation.getDisplayedEntities(); }
  getDisplayedProjection(): readonly ProjectedEntityView[] { return this.presentation.displayedEntities(); }

  onDestroy(listener: () => void): () => void {
    if (this.disposed) {
      listener();
      return () => undefined;
    }
    this.destroyListeners.add(listener);
    return () => this.destroyListeners.delete(listener);
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.booted = false;
    if (this.animationFrameId !== null) {
      window.cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.resizeObserver?.disconnect();
    this.removeGlobalListeners();
    this.pointer.dispose();
    this.pressedKeys.clear();
    this.renderer.dispose();
    for (const listener of this.destroyListeners) listener();
    this.destroyListeners.clear();
  }

  private readonly frame = (timeMs: number): void => {
    if (this.disposed) return;
    try {
      const elapsedMs = this.lastFrameTimeMs === null
        ? 0
        : Math.max(0, timeMs - this.lastFrameTimeMs);
      const simulationDeltaMs = frameSimulationDelta(elapsedMs, this.simulationSpeedMultiplier);
      const cameraDeltaMs = Math.min(MAX_CAMERA_FRAME_DELTA_MS, elapsedMs);
      this.lastFrameTimeMs = timeMs;
      // After a halt the world may be mid-tick, so it never steps again — but
      // camera and renderer keep going, so the stopped match stays lookable.
      const halted = this.frameHalt.current() !== null;
      const report = halted ? undefined : this.bridge.step(simulationDeltaMs);
      this.camera.update(timeMs, cameraDeltaMs);
      // Only the live, unpaused end state gets a little real time to finish a collapse.
      const finished = report?.refusedBecause === 'match-over' && report.ticks === 0;
      if (!halted) this.syncFromBridge(false, finished ? cameraDeltaMs : 0);
      this.renderer.frame(this.camera.getState(), simulationDeltaMs, 'if-needed');
      this.timings.record(elapsedMs);
    } catch (error) {
      // The reschedule below was this callback's LAST statement, so a throw
      // above it ended the loop with nothing said. A second failure stops it.
      if (this.frameHalt.record(error) === 'stop') {
        this.animationFrameId = null;
        return;
      }
    }
    if (this.disposed) return;
    this.animationFrameId = window.requestAnimationFrame(this.frame);
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const size = this.hostSize();
    this.camera.resize(size.width, size.height);
  };

  private readonly handleFullscreenChange = (): void => {
    this.camera.resetEdgePanState();
    this.handleResize();
  };

  private readonly handleVisibilityChange = (): void => {
    this.requestWorldFrame();
    this.timings.reset();
    this.lastFrameTimeMs = null;
    this.pressedKeys.clear();
    this.pointer.reset();
    this.camera.resetEdgePanState();
  };

  private installGlobalListeners(): void {
    this.renderer.canvas.addEventListener('dblclick', this.handleDoubleClick);
    this.renderer.canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private removeGlobalListeners(): void {
    this.renderer.canvas.removeEventListener('dblclick', this.handleDoubleClick);
    this.renderer.canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private readonly handleDoubleClick = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly handleCanvasPointerDown = (): void => {
    this.renderer.canvas.focus({ preventScroll: true });
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event.target)) return;
    if (isCameraKey(event.code)) {
      this.pressedKeys.add(event.code);
      event.preventDefault();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.pointer.reset();
    this.camera.resetEdgePanState();
  };

  /** The view on screen in iso pixels: what a double-click selects over. */
  private viewIsoBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const { viewX, viewY, viewWidth, viewHeight } = this.camera.getState();
    return { minX: viewX, minY: viewY, maxX: viewX + viewWidth, maxY: viewY + viewHeight };
  }

  private hostSize(): { width: number; height: number } {
    return {
      width: Math.max(1, this.host.clientWidth || window.innerWidth || 1),
      height: Math.max(1, this.host.clientHeight || window.innerHeight || 1),
    };
  }

  private assertActive(): void {
    if (!this.isBooted()) throw new Error('AoeVoxelGameView is disposed.');
  }
}
