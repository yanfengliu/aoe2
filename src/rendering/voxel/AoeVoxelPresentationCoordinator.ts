import { COLLAPSE_TICKS } from '../../game/simulation/renderViewTypes';
import { HUMAN_PLAYER_ID, TPS } from '../../game/simulation/prototypeScenario';
import type {
  ProjectedEntityView,
  RenderState,
} from '../../game/simulation/types';
import { constructionStage } from '../foundry/constructionStage';
import { createDisplayedPositionSmoother } from '../displayedPositionSmoother';
import { renderIdentityKey } from '../renderIdentityKey';
import { worldToIso } from '../isometricProjection';
import { computeBaseFocusCell } from '../isoViewHelpers';
import type {
  BuildingVisualState,
  DisplayedEntityState,
  EntityHealthBarState,
  PlacementPreviewViewState,
  PlacementPreviewVisualState,
  SelectionBoxState,
} from '../viewTypes';
import { DEATH_FEED_WINDOW_TICKS, type AoeVoxelOverlayInput } from './aoeVoxelOverlayParts';

export interface VoxelPresentationBridge {
  getRenderState(): RenderState;
  getRenderInterpolationAlpha(): number;
}

export interface AoeVoxelPresentationCoordinatorDeps {
  readonly getBridge: () => VoxelPresentationBridge;
  readonly isActive: () => boolean;
  readonly needsSnapshot?: () => boolean;
  readonly getPlacementPreviewState: () => PlacementPreviewViewState | null;
  readonly getSelectionBoxState: () => SelectionBoxState | null;
  readonly centerCameraOnWorldPosition: (cellX: number, cellY: number) => void;
  readonly present: (
    entities: readonly ProjectedEntityView[],
    simulationDisplayTimeMs: number,
    overlays: AoeVoxelOverlayInput,
  ) => void;
}

export interface AoeVoxelPresentationCoordinator {
  syncFromBridge(force?: boolean, finishedMs?: number): void;
  resetForBridgeSwap(): () => void;
  displayedEntities(): ProjectedEntityView[];
  getPlacementPreviewVisualState(): PlacementPreviewVisualState | null;
  getBuildingVisualStates(): BuildingVisualState[];
  getEntityHealthBarStates(): EntityHealthBarState[];
  getDisplayedEntities(): DisplayedEntityState[];
}

const CELL_SIZE = 24;

function placementVisual(
  preview: PlacementPreviewViewState | null,
): PlacementPreviewVisualState | null {
  if (!preview) return null;
  return {
    ...preview,
    strokeWidth: 2,
    cellOutlineCount: preview.width * preview.height,
    blockedMarkerCount: preview.isValid ? 0 : 1,
  };
}

function buildingStates(entities: readonly ProjectedEntityView[]): BuildingVisualState[] {
  return entities
    .filter((entity) => entity.kind === 'building' && !entity.isMemory)
    .map((entity) => {
      const isConstruction = entity.visualVariant === 'construction';
      return {
        id: entity.id,
        buildingType: entity.entityType,
        owner: entity.owner,
        cellX: entity.x,
        cellY: entity.y,
        footprintWidthCells: entity.footprintWidth,
        footprintHeightCells: entity.footprintHeight,
        widthPx: entity.footprintWidth * CELL_SIZE,
        heightPx: entity.footprintHeight * CELL_SIZE,
        visualVariant: entity.visualVariant,
        hasFoundationSlab: isConstruction,
        hasScaffoldPosts: isConstruction,
        hasStructureBody: !isConstruction || !!constructionStage(entity),
        hasRoofAccent: !isConstruction,
        hasConstructionIndicator: isConstruction,
        hasCompletionAccent: !isConstruction,
      };
    });
}

function entityHeightPixels(entity: ProjectedEntityView): number {
  if (entity.kind === 'building') {
    return CELL_SIZE * (1.2 + Math.max(entity.footprintWidth, entity.footprintHeight) * 0.5);
  }
  if (entity.entityType === 'tree') return CELL_SIZE * 2;
  return CELL_SIZE * Math.max(1, entity.size * 1.5);
}

function healthStates(entities: readonly ProjectedEntityView[]): EntityHealthBarState[] {
  return entities.flatMap((entity) => {
    if (
      entity.kind === 'tile'
      || entity.isMemory
      || entity.currentHp === null
      || entity.maxHp === null
      || entity.maxHp <= 0
    ) return [];
    const center = worldToIso(
      entity.x + (entity.kind === 'building' ? entity.footprintWidth / 2 : 0.5),
      entity.y + (entity.kind === 'building' ? entity.footprintHeight / 2 : 0.5),
    );
    const width = entity.kind === 'building'
      ? Math.max(24, entity.footprintWidth * CELL_SIZE * 0.7)
      : Math.max(18, CELL_SIZE * entity.size);
    const entityTopPx = center.y - entityHeightPixels(entity);
    return [{
      id: entity.id,
      entityKind: entity.kind,
      entityType: entity.entityType,
      owner: entity.owner,
      currentHp: entity.currentHp,
      maxHp: entity.maxHp,
      fillRatio: Math.max(0, Math.min(1, entity.currentHp / entity.maxHp)),
      barX: center.x - width / 2,
      barY: entityTopPx - 8,
      barWidthPx: width,
      barHeightPx: 4,
      entityTopPx,
    }];
  });
}

export function createAoeVoxelPresentationCoordinator(
  deps: AoeVoxelPresentationCoordinatorDeps,
): AoeVoxelPresentationCoordinator {
  let lastRenderedTick = -1;
  let lastInterpolationAlpha = Number.NaN;
  let lastInteractionKey = '';
  let lastSelectionKey = '';
  // Where each live unit is DRAWN: the sim's sampled trajectory replayed a
  // step cadence behind, so a walk reads as continuous motion rather than the
  // move-and-stop pulse of blending only adjacent ticks (v0.3.192). The
  // smoother keeps its own per-unit history, under the rule the render
  // store's prior-position frame used to enforce: a unit absent from the
  // previously presented tick starts fresh at the sim position. A frame that
  // COALESCED several ticks does not — a forward gap is bracketed by two
  // observed sim positions, so it is ordinary walking seen at its endpoints
  // and it glides, bounded by the smoother's own 1.5-tile distance guard.
  let smoother = createDisplayedPositionSmoother();
  let bridgeSwapPending = false;
  let displayedEntities: ProjectedEntityView[] = [];
  let hasCenteredOnBase = false;
  let lastPlacementVisual: PlacementPreviewVisualState | null = null;
  // The selection's key is read off a list once, not on every frame: the render state hands back the same array
  // until something on it changes, a selection included, and the list holds an entity for every map cell (work
  // 150 M2b).
  let keyedSelection: { readonly entities: readonly ProjectedEntityView[]; readonly key: string } | null = null;

  function selectionKeyOf(entities: readonly ProjectedEntityView[]): string {
    if (keyedSelection?.entities !== entities) {
      keyedSelection = {
        entities,
        key: entities.filter((entity) => entity.selected).map(renderIdentityKey).join(','),
      };
    }
    return keyedSelection.key;
  }

  function interactionKey(): string {
    const placement = bridgeSwapPending ? null : deps.getPlacementPreviewState();
    const box = bridgeSwapPending ? null : deps.getSelectionBoxState();
    return JSON.stringify({
      placement,
      box: box
        ? [box.startX, box.startY, box.currentX, box.currentY, box.previewEntityIds]
        : null,
    });
  }

  let settlingTicks = 0;

  function syncFromBridge(force = false, finishedMs = 0): void {
    if (!deps.isActive()) return;
    const bridge = deps.getBridge();
    const state = bridge.getRenderState();
    const alpha = bridge.getRenderInterpolationAlpha();
    const losses = state.frame?.recentBuildingLosses;
    const now = state.tick + alpha;
    let nextSettling = state.tick === lastRenderedTick ? settlingTicks : 0;
    if (finishedMs > 0 && state.frame) {
      // Spend real time only until the last witnessed impact has settled.
      // A pause never enters here, and a seek starts with a fresh clock.
      let duration = 0;
      for (const loss of losses ?? []) duration = Math.max(duration, COLLAPSE_TICKS - (now - loss.tick));
      for (const death of state.frame.recentUnitDeaths) {
        duration = Math.max(duration, DEATH_FEED_WINDOW_TICKS - (now - death.tick));
      }
      nextSettling = Math.min(duration, nextSettling + finishedMs * TPS / 1000);
    }
    const nextInteractionKey = interactionKey();
    const nextSelectionKey = selectionKeyOf(state.entities);
    if (
      !force
      && !deps.needsSnapshot?.()
      && settlingTicks === nextSettling
      && state.tick === lastRenderedTick
      && Math.abs(alpha - lastInterpolationAlpha) < 0.001
      && nextInteractionKey === lastInteractionKey
      && nextSelectionKey === lastSelectionKey
    ) return;

    settlingTicks = nextSettling;
    lastRenderedTick = state.tick;
    lastInterpolationAlpha = alpha;
    lastInteractionKey = nextInteractionKey;
    lastSelectionKey = nextSelectionKey;
    displayedEntities = smoother.apply(state.entities, state.tick, alpha, state.frame);

    const placement = bridgeSwapPending ? null : deps.getPlacementPreviewState();
    const selectionBox = bridgeSwapPending ? null : deps.getSelectionBoxState();
    deps.present(displayedEntities, now * 1_000 / TPS, {
      // Keep the original impact timestamp, positions, arrows and simulation clock.
      // Expire the display records too, so vegetation can return after conquest.
      projectileAlpha: alpha,
      frame: settlingTicks && state.frame ? {
        ...state.frame,
        recentUnitDeaths: state.frame.recentUnitDeaths
          .filter(death => now - death.tick + settlingTicks < DEATH_FEED_WINDOW_TICKS)
          .map(death => ({ ...death, settlingTicks })),
        recentBuildingLosses: losses
          ?.filter(loss => now - loss.tick + settlingTicks < COLLAPSE_TICKS)
          .map(loss => ({ ...loss, settlingTicks })),
      } : state.frame,
      placementPreview: placement,
      selectionPreviewEntityIds: selectionBox?.previewEntityIds ?? [],
      selectionBox,
    });
    bridgeSwapPending = false;
    if (!hasCenteredOnBase) {
      const focus = computeBaseFocusCell(displayedEntities, HUMAN_PLAYER_ID);
      if (focus) {
        deps.centerCameraOnWorldPosition(focus.cellX, focus.cellY);
        hasCenteredOnBase = true;
      }
    }

    lastPlacementVisual = placementVisual(placement);
  }

  function resetForBridgeSwap(): () => void {
    const previous = { lastRenderedTick, lastInterpolationAlpha, lastInteractionKey,
      lastSelectionKey, smoother, displayedEntities, lastPlacementVisual,
      hasCenteredOnBase, bridgeSwapPending, settlingTicks };
    settlingTicks = 0;
    lastRenderedTick = -1;
    lastInterpolationAlpha = Number.NaN;
    lastInteractionKey = '';
    lastSelectionKey = '';
    smoother = createDisplayedPositionSmoother();
    bridgeSwapPending = true;
    displayedEntities = [];
    lastPlacementVisual = null;
    return () => {
      ({ lastRenderedTick, lastInterpolationAlpha, lastInteractionKey,
        lastSelectionKey, smoother, displayedEntities, lastPlacementVisual,
        hasCenteredOnBase, bridgeSwapPending, settlingTicks } = previous);
    };
  }

  return {
    syncFromBridge,
    resetForBridgeSwap,
    displayedEntities: () => displayedEntities,
    getPlacementPreviewVisualState: () => lastPlacementVisual
      ? { ...lastPlacementVisual }
      : null,
    // Built when they are asked for, from the entities last presented, which is what they were built from on
    // every frame until work 150 M2b; only a test reads them.
    getBuildingVisualStates: () => buildingStates(displayedEntities),
    getEntityHealthBarStates: () => healthStates(displayedEntities),
    getDisplayedEntities: () => displayedEntities.map((entity) => ({
      id: entity.id,
      kind: entity.kind,
      entityType: entity.entityType,
      owner: entity.owner,
      x: entity.x,
      y: entity.y,
    })),
  };
}
