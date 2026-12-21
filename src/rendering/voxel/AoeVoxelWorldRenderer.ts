import {
  ACESFilmicToneMapping,
  Scene,
  WebGLRenderer,
  type ToneMapping,
  type WebGLRendererParameters,
} from 'three';
import type { ApplyResultV1, DeltaApplyResultV1, InstanceBatchV1, RenderDeltaV1, RenderSnapshotV1 } from 'voxel/core';
import {
  ThreeRenderRuntime,
  type RendererLike,
  type ThreeCaptureResult,
  type ThreeFrameContext,
  type ThreeRenderMetrics,
  type ThreeRenderRuntimeOptions,
} from 'voxel/three';

import type { ProjectedEntityView } from '../../game/simulation/types';
import { ProjectedShadows, projectedBatch } from './ProjectedShadows';
import { WorldFramePresenter } from './WorldFramePresenter';
import type { CameraState } from '../viewTypes';
import { cameraStateToVoxelView, type AoeVoxelCameraView } from './aoeCameraSync';
import { SunShadows } from '../foundry/SunShadows';
import { WorldModels, type ModelFrame } from '../foundry/WorldModels';
import { AoeDeGround } from './aoeDeGround';
import { KeptDeGroundPacking } from './aoeDeGroundPacking';
import {
  deGroundTierFor,
  isCpuRasteriser,
  probeCpuRasteriser,
  readDeGroundTierOverride,
  webglRendererName,
  type DeGroundTier,
  type RendererNamingContext,
} from './aoeDeGroundTier';
import { AoeVoxelAdapter } from './aoeVoxelAdapter';
import { acceptAoeVoxelSnapshot } from './aoeVoxelSnapshotDelta';
import { AOE_DAYLIGHT } from './aoeVoxelDaylight';
import type { AoeVoxelOverlayInput } from './aoeVoxelOverlayParts';
import type { AoeUnitMotionHistory } from './aoeVoxelUnitAnimation';
import { matrixForPart } from './aoeVoxelRecipeTypes';
import {
  findPreparedVoxelEntitiesAtIsoPoint,
  preparedVoxelEntityHitRegions,
  type PreparedVoxelHitState,
  type VoxelHitPurpose,
} from './aoeVoxelHitProxy';
import type { VoxelIsoPoint } from './aoeVoxelGeometry';
import type { OccludedUnitState } from './aoeVoxelOcclusionSilhouettes';

export interface AoeVoxelRuntime {
  acceptSnapshot(snapshot: RenderSnapshotV1): ApplyResultV1;
  acceptDelta?(delta: RenderDeltaV1): DeltaApplyResultV1;
  frame(context: ThreeFrameContext): void;
  setView(center: { readonly x: number; readonly y: number; readonly z: number }, zoom?: number): void;
  resize(width: number, height: number, pixelRatio?: number): void;
  capture(): ThreeCaptureResult;
  metrics(): ThreeRenderMetrics;
  dispose(): void;
}

/** The WebGL features used for daylight, ground quality and device recovery. */
export interface ToneMappedRenderer extends RendererLike {
  toneMapping: ToneMapping;
  toneMappingExposure: number;
  getContext?(): RendererNamingContext;
  getContextAttributes?(): WebGLContextAttributes | null;
}

export interface AoeVoxelWorldRendererOptions {
  readonly host: HTMLElement;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio?: number;
  readonly createRuntime?: (options: ThreeRenderRuntimeOptions) => AoeVoxelRuntime;
  /** Builds the WebGL renderer the runtime draws with; a seam for tests. */
  readonly createWebGLRenderer?: (parameters: WebGLRendererParameters) => ToneMappedRenderer;
  /** Probes whether the browser draws WebGL on a CPU rasteriser; a seam for tests. */
  readonly probeCpuRasteriser?: () => boolean;
}

export interface AoeVoxelRendererState {
  readonly mode: 'voxel';
  readonly ground: 'textured';
  readonly groundTier: DeGroundTier;
  readonly sunShadows: boolean;
  /** Projected triangles submitted outside Voxel's instance count. */
  readonly projectedShadowTriangles: number;
  /** The renderer the canvas's WebGL context names, which the tier is read from; null when it names none. */
  readonly rasteriser: string | null;
  readonly metrics: ThreeRenderMetrics;
  /** Submitted art counts before per-object frustum culling. */
  readonly models: ReturnType<WorldModels['stats']>;
  /** Every runtime draw so far, by the frame loop or by a hit test that had
   *  to draw first. A call while the context is lost or restoring draws
   *  nothing; `metrics.frames` counts the frames the runtime committed. */
  readonly framesDrawn: number;
}

// With the daylight rig and ACES, a fog value of 0.6 gives remembered
// grass about half the luminance of a lit cell at the same zoom.
const EXPLORED_LIGHT = 0.6;

function defaultWebGLRenderer(parameters: WebGLRendererParameters): ToneMappedRenderer {
  return new WebGLRenderer(parameters);
}

export interface PresentedVoxelPartMatrix {
  readonly revision: number;
  readonly key: string;
  readonly matrix: readonly number[];
}

function defaultRuntime(options: ThreeRenderRuntimeOptions): AoeVoxelRuntime {
  return new ThreeRenderRuntime(options);
}

export class AoeVoxelWorldRenderer {
  readonly canvas: HTMLCanvasElement;
  private adapter: AoeVoxelAdapter;
  private readonly snapshotMode: 'detached' | 'borrowed';
  private bridgeEpochIndex = 0;
  private lastSnapshot: RenderSnapshotV1 | null = null;
  private readonly runtime: AoeVoxelRuntime;
  private readonly pixelRatio: number;
  private width: number;
  private height: number;
  private readonly frames = new WorldFramePresenter();
  private pendingHitState: PreparedVoxelHitState | null = null;
  private presentedHitState: PreparedVoxelHitState | null = null;
  private animationNowMs = 0;
  private animationClockInitialized = false;
  // Game time minus the monotonic time consumed by Voxel and picking.
  private displayOffsetMs: number | null = 0;
  private presentedNowMs = 0;
  private presentedZoom = 1;
  private paintedView: AoeVoxelCameraView | null = null;
  private disposed = false;
  private webglRenderer: ToneMappedRenderer | null = null;
  // The scene the runtime draws is AoE's, lent to it, so it can hold AoE's own ground mesh beside the voxel
  // content; the runtime adds only its root group and its daylight rig, which lights both.
  private readonly scene = new Scene();
  private readonly models = new WorldModels(this.scene, 'isometric');
  private readonly sunlight = new SunShadows();
  private pendingModels: ModelFrame | null = null;
  private readonly projected?: ProjectedShadows;
  private pendingShadow?: InstanceBatchV1;

  private readonly ground = new AoeDeGround(this.models.reflections, this.models.treeFields);
  // The ground's bytes, packed once a tick and kept for the frames between (aoeDeGroundPacking.ts).
  private readonly groundPacking = new KeptDeGroundPacking();
  // Read once, when the renderer is built; null lets the renderer's name decide.
  private readonly groundTierOverride = readDeGroundTierOverride();
  private rasteriser: string | null = null;
  private cpuRasteriser = false;
  // A restored context can be a different renderer: Chromium falls back to SwiftShader when its GPU process fails.
  private readonly onContextRestored = (): void => {
    this.requestFrame();
    this.frames.contextRestored();
    this.detectGroundTier();
    this.selectShadows();
  };

  constructor(options: AoeVoxelWorldRendererOptions) {
    // Preserve the ordinary, independently writable contract for injected runtimes.
    this.snapshotMode = options.createRuntime ? 'detached' : 'borrowed';
    this.adapter = new AoeVoxelAdapter({ models: true, snapshotMode: this.snapshotMode });
    this.width = options.width;
    this.height = options.height;
    this.pixelRatio = options.pixelRatio ?? 1;
    this.canvas = options.host.ownerDocument.createElement('canvas');
    this.canvas.className = 'voxel-world-canvas';
    this.canvas.setAttribute('aria-label', 'Age of Empires voxel world');
    this.canvas.setAttribute('role', 'application');
    this.canvas.tabIndex = 0;
    this.canvas.dataset.worldRenderer = 'voxel';

    const createRuntime = options.createRuntime ?? defaultRuntime;
    const createWebGLRenderer = options.createWebGLRenderer ?? defaultWebGLRenderer;
    this.scene.add(this.ground.mesh);
    if (!options.createRuntime) {
      this.projected = new ProjectedShadows();
      this.scene.add(this.projected.mesh);
    }
    const cpuRasteriser = options.probeCpuRasteriser
      ? options.probeCpuRasteriser()
      : !options.createRuntime && !options.createWebGLRenderer && probeCpuRasteriser(options.host.ownerDocument);
    this.runtime = createRuntime({
      canvas: this.canvas,
      scene: this.scene,
      width: this.width,
      height: this.height,
      pixelRatio: this.pixelRatio,
      rendererFactory: (parameters) => {
        const renderer = createWebGLRenderer(parameters);
        renderer.toneMapping = ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.5;
        this.webglRenderer = renderer;
        this.detectGroundTier();
        return renderer;
      },
      tileWidthPixels: 64,
      tileHeightPixels: 32,
      // Shared with the cast-shadow projector.
      daylight: AOE_DAYLIGHT,
      rendererParameters: {
        alpha: true,
        antialias: !cpuRasteriser,
        stencil: true,
        powerPreference: 'high-performance',
      },
    });
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.selectShadows();
    options.host.append(this.canvas);
  }

  /** A restored device can need different shadow geometry while paused. */
  get needsSnapshot(): boolean { return !!this.pendingModels && this.pendingModels.sunlight !== this.sunlight.enabled; }

  private selectShadows(): void {
    this.adapter.useSunMap(this.sunlight.select(this.scene, this.webglRenderer, this.ground.mesh,
      this.rasteriser, this.ground.tier === 'blend'));
  }

  /** The ground's tier from the renderer the WebGL context names (aoeDeGroundTier.ts), unless storage overrides it. */
  private detectGroundTier(): void {
    this.models.useCoverStencil(this.webglRenderer?.getContextAttributes?.()?.stencil ?? true);
    this.rasteriser = webglRendererName(this.webglRenderer?.getContext?.());
    this.cpuRasteriser = this.rasteriser !== null && isCpuRasteriser(this.rasteriser);
    this.ground.setTier(this.groundTierOverride ?? deGroundTierFor(this.rasteriser));
    const root = this.canvas.ownerDocument?.documentElement;
    if (root) {
      if (this.cpuRasteriser) root.dataset.cpuRasteriser = 'true';
      else delete root.dataset.cpuRasteriser;
    }
  }

  present(
    entities: readonly ProjectedEntityView[],
    simulationDisplayTimeMs: number,
    overlays?: AoeVoxelOverlayInput,
  ): void {
    this.assertActive();
    // The textured ground takes the same frame's cells and fog, so it shows with the snapshot it belongs to.
    // Packed before the snapshot is accepted: if packing throws, the runtime keeps the previous frame whole
    // and avoids mixing a new snapshot with stale ground.
    const ground = this.groundPacking.pack(entities, overlays?.frame ?? null, EXPLORED_LIGHT);
    // Keep Voxel time monotonic. After a bridge swap the first frame
    // starts where the outgoing clock stopped. Rewinding within a bridge
    // also holds that clock. Ground waves use the displayed time directly.
    const rebase = this.animationClockInitialized && (this.displayOffsetMs === null
      || simulationDisplayTimeMs - this.displayOffsetMs < this.animationNowMs);
    const offset = rebase ? simulationDisplayTimeMs - this.animationNowMs : (this.displayOffsetMs ?? 0);
    const source = this.adapter.createSnapshot(entities, simulationDisplayTimeMs, overlays);
    // Only the built-in renderer draws projected triangles directly in the
    // shared scene. Injected runtimes still receive the complete snapshot.
    const shadow = this.projected && projectedBatch(source);
    const snapshot = shadow ? { ...source, batches: source.batches.filter(row => row !== shadow) } : source;
    const result = acceptAoeVoxelSnapshot(this.runtime, snapshot, this.lastSnapshot);
    if (result.status === 'rejected') {
      throw new Error(
        `Voxel snapshot rejected (${result.code} at ${result.path}): ${result.message}`,
      );
    }
    this.lastSnapshot = snapshot;
    this.ground.update(ground, simulationDisplayTimeMs);
    if (!rebase) this.animationNowMs = simulationDisplayTimeMs - offset;
    this.animationClockInitialized = true;
    this.displayOffsetMs = offset;
    const hitState = this.adapter.latestHitState();
    if (
      !hitState
      || hitState.epoch !== result.epoch
      || hitState.revision !== result.revision
    ) throw new Error('Voxel hit state did not match the accepted render snapshot.');
    this.pendingHitState = hitState;
    this.pendingModels = this.adapter.modelFrame();
    this.pendingShadow = shadow;
  }

  /** Invalidate the retained picture without advancing the clock or the hit state. */
  requestFrame(): void { this.paintedView = null; }

  frame(
    camera: CameraState,
    deltaMs: number,
    mode: 'force' | 'if-needed' = 'force',
  ): void {
    this.assertActive();
    const view = cameraStateToVoxelView(camera);
    // Only the normal animation loop can reuse a picture. Forced draws,
    // captures and a new hit state still require the full handoff below.
    const last = this.paintedView;
    if (mode === 'if-needed' && last && this.pendingHitState === this.presentedHitState
      && last.width === view.width && last.height === view.height && last.zoom === view.zoom
      && last.center.x === view.center.x && last.center.z === view.center.z
      && this.isInteractionReady()) return;
    this.paintedView = null;
    if (view.width !== this.width || view.height !== this.height) {
      this.width = view.width;
      this.height = view.height;
      this.runtime.resize(this.width, this.height, this.pixelRatio);
    }
    this.projected?.update(this.pendingShadow, this.pendingModels);
    const revision = this.models.update(
      this.pendingModels,
      this.sunlight.enabled,
      view,
      this.ground.coastField,
      this.cpuRasteriser,
    );
    this.ground.frame(view);
    this.sunlight.update(view, revision);
    this.runtime.setView(view.center, view.zoom);
    const metrics = this.frames.draw(this.runtime, this.animationNowMs, deltaMs);
    if (
      metrics.state === 'running'
      && this.pendingHitState
      && metrics.presentedEpoch === this.pendingHitState.epoch
      && metrics.presentedRevision === this.pendingHitState.revision
    ) this.presentedHitState = this.pendingHitState;
    if (
      metrics.state === 'running'
      && this.presentedHitState
      && metrics.presentedEpoch === this.presentedHitState.epoch
      && metrics.presentedRevision === this.presentedHitState.revision
    ) {
      this.presentedNowMs = this.animationNowMs;
      this.presentedZoom = camera.zoom;
      this.paintedView = view;
    }
  }

  resetForBridgeSwap(): void {
    this.assertActive();
    this.requestFrame();
    this.pendingModels = null;
    this.pendingShadow = undefined;
    this.adapter = new AoeVoxelAdapter({
      models: true, snapshotMode: this.snapshotMode, epochPrefix: `aoe2:bridge:${++this.bridgeEpochIndex}`,
    });
    this.adapter.useSunMap(this.sunlight.enabled);
    this.displayOffsetMs = null;
    this.pendingHitState = null;
    this.presentedHitState = null;
  }

  /** Rollback covers synchronous preparation/admission failures while the runtime remains usable. */
  beginBridgeSwap(): { commit(): void; rollback(): void } {
    this.assertActive();
    const previous = { adapter: this.adapter, pendingModels: this.pendingModels, displayOffsetMs: this.displayOffsetMs,
      pendingHitState: this.pendingHitState, presentedHitState: this.presentedHitState,
      animationNowMs: this.animationNowMs, animationClockInitialized: this.animationClockInitialized,
      pendingShadow: this.pendingShadow, lastSnapshot: this.lastSnapshot };
    const groundUpdate = this.ground.beginUpdate();
    this.resetForBridgeSwap();
    return {
      commit: () => groundUpdate.commit(),
      rollback: () => {
        const incomingWasAccepted = this.lastSnapshot !== previous.lastSnapshot;
        groundUpdate.rollback();
        Object.assign(this, previous);
        if (incomingWasAccepted && previous.lastSnapshot) {
          const result = this.runtime.acceptSnapshot(previous.lastSnapshot);
          if (result.status === 'rejected') {
            throw new Error(`Outgoing voxel snapshot could not be restored (${result.code} at ${result.path}): ${result.message}`);
          }
        }
      },
    };
  }

  state(): AoeVoxelRendererState {
    return {
      mode: 'voxel',
      ground: 'textured',
      groundTier: this.ground.tier,
      sunShadows: this.sunlight.enabled,
      projectedShadowTriangles: (this.projected?.mesh.geometry.drawRange.count ?? 0) / 3,
      rasteriser: this.rasteriser,
      metrics: this.runtime.metrics(),
      models: this.models.stats(),
      framesDrawn: this.frames.draws,
    };
  }

  inspectUnitMotion(identity: string): AoeUnitMotionHistory | null {
    this.assertActive();
    return this.adapter.inspectUnitMotion(identity);
  }

  /** Bounded read-only diagnostic for browser presentation proofs. */
  inspectPresentedPartMatrix(
    identity: string,
    partSuffix: string,
  ): PresentedVoxelPartMatrix | null {
    this.assertActive();
    if (!this.isInteractionReady() || !this.presentedHitState) return null;
    const key = `${identity}:${partSuffix}`;
    if (partSuffix.startsWith('model-')) {
      const matrix = this.models.inspectMatrix(identity, partSuffix);
      return matrix && { revision: this.presentedHitState.revision, key, matrix };
    }
    for (const entity of this.presentedHitState.entities) {
      const part = entity.parts.find((candidate) => candidate.key === key);
      if (part) {
        return {
          revision: this.presentedHitState.revision,
          key,
          matrix: [...matrixForPart(part)],
        };
      }
    }
    return null;
  }

  /** Units whose behind-building silhouette cue fired in the latest snapshot. */
  getOccludedUnitStates(): readonly OccludedUnitState[] {
    this.assertActive();
    return this.adapter.latestOccludedUnits();
  }

  isInteractionReady(): boolean {
    this.assertActive();
    const metrics = this.runtime.metrics();
    return metrics.state === 'running'
      && metrics.acceptedEpoch !== null
      && metrics.acceptedRevision !== null
      && metrics.acceptedEpoch === metrics.presentedEpoch
      && metrics.acceptedRevision === metrics.presentedRevision
      && metrics.presentedEpoch === this.presentedHitState?.epoch
      && metrics.presentedRevision === this.presentedHitState.revision;
  }

  findPresentedEntitiesAtIsoPoint(
    isoX: number,
    isoY: number,
    purpose: VoxelHitPurpose,
    allowNearby = true,
  ): ProjectedEntityView[] {
    if (!this.isInteractionReady() || !this.presentedHitState) return [];
    return findPreparedVoxelEntitiesAtIsoPoint(
      this.presentedHitState.entities,
      isoX,
      isoY,
      purpose,
      this.presentedNowMs,
      this.models.surfaces,
      allowNearby ? 1 / this.presentedZoom : 0,
    );
  }

  /** The presented hit polygons of these entities, at the presented pose and
   *  animation time, as a click tests them; none before the state is ready. */
  presentedHitPolygons(ids: ReadonlySet<number>): Map<number, VoxelIsoPoint[][]> {
    const polygons = new Map<number, VoxelIsoPoint[][]>();
    if (!this.isInteractionReady() || !this.presentedHitState) return polygons;
    for (const [index, prepared] of this.presentedHitState.entities.entries()) {
      if (!ids.has(prepared.entity.id) || prepared.entity.isMemory) continue;
      polygons.set(prepared.entity.id, this.models.surfaces.outlines(index)
        ?? preparedVoxelEntityHitRegions(prepared, this.presentedNowMs).map(({ polygon }) => [...polygon]));
    }
    return polygons;
  }

  captureWorld(): ThreeCaptureResult {
    this.assertActive();
    return this.runtime.capture();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pendingHitState = null;
    this.presentedHitState = null;
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (this.rasteriser !== null && isCpuRasteriser(this.rasteriser)) {
      delete this.canvas.ownerDocument?.documentElement?.dataset.cpuRasteriser;
    }
    // The ground first: disposing the runtime disposes the WebGL renderer, after which Three no longer tracks
    // the ground's textures and could not free them.
    this.sunlight.dispose();
    this.projected?.dispose();
    this.models.dispose();
    this.ground.dispose();
    this.runtime.dispose();
    this.canvas.remove();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('AoeVoxelWorldRenderer is disposed.');
  }
}
