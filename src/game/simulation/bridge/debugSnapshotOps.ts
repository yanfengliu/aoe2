// Debug-overlay snapshot. Aggregates per-unit move targets, per-owner AI
// summaries, and the coarse-vs-fine position probe into a single
// `SimulationDebugSnapshot`. Pure read-only over the bridge's side maps.

import type { Position } from 'civ-engine';
import { createRenderMetricsCapture } from '../renderMetricsCapture';
import type {
  DebugSnapshotReader,
  SimulationDebugSnapshot,
  UnitTransformComponent,
} from '../types';
import { UNIT_SUBGRID_RESOLUTION } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec, TIER_3_SLOTS, unitCommandsCodec } from './bridgeStateSerialize';
import type { DropOffWalkFieldStats } from './dropOffWalkField';
import type { BuilderReachabilityStats } from './builderReachability';
import type { PlacementKnowledgeStats } from './placementKnowledge';
import type { PlacementSearchStats } from './placementSearch';

import { sampleUnitTraffic, type TrafficDebugSource } from './unitTrafficDebug';

export interface DebugSnapshotOpsDeps extends TrafficDebugSource {
  // Phase 2D: aiStates migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  pendingSystemCommands(): number;
  /** The drop-off walk field's rebuild count and cost (dropOffWalkField.ts),
   *  read lazily because the field is wired after this snapshot is. */
  walkFieldStats?: () => DropOffWalkFieldStats | null;
  /** The placement-reachability labelling cost, read lazily for the same
   *  reason: it is wired after this snapshot is. */
  builderReachStats?: () => BuilderReachabilityStats | null;
  /** The player's explored-ground labelling cost (placementKnowledge.ts),
   *  wired after this snapshot is, like the two above. */
  placementKnowledgeStats?: () => PlacementKnowledgeStats | null;
  /** The AI site search's floods, refusals and cost (aiSitePlacement.ts),
   *  read lazily because the search is wired after the snapshot is. */
  aiSitePlacementStats?: () => PlacementSearchStats | null;
}

export function createDebugSnapshotOps(deps: DebugSnapshotOpsDeps): {
  getDebugSnapshot: DebugSnapshotReader;
} {
  const { world, accessor } = deps;
  const capture = createRenderMetricsCapture(world);

  const getDebugSnapshot: DebugSnapshotReader = (focus) => {
    const unitPaths: SimulationDebugSnapshot['unitPaths'] = [];
    for (const [unitId, command] of accessor.get(unitCommandsCodec).entries()) {
      const position = world.getComponent<Position>(unitId, 'position');
      if (!position) continue;
      unitPaths.push({
        id: unitId,
        fromX: position.x,
        fromY: position.y,
        toX: command.target.x,
        toY: command.target.y,
        commandType: command.type,
      });
    }

    const aiSummaries: SimulationDebugSnapshot['aiSummaries'] = [];
    for (const [owner, aiState] of accessor.get(aiStatesCodec).entries()) {
      aiSummaries.push({
        owner,
        difficulty: aiState.difficulty,
        plan: aiState.plan,
        villagerTargets: { ...aiState.villagerTargets } as Partial<Record<string, number>>,
        attackGroupSize: aiState.attackGroup.length,
      });
    }

    const coarseVsFine: SimulationDebugSnapshot['coarseVsFine'] = [];
    for (const unitId of world.query('position', 'unit', 'unitTransform')) {
      const position = world.getComponent<Position>(unitId, 'position');
      const transform = world.getComponent<UnitTransformComponent>(unitId, 'unitTransform');
      if (!position || !transform) continue;
      coarseVsFine.push({
        id: unitId,
        coarseX: position.x,
        coarseY: position.y,
        fineX: transform.fineX / UNIT_SUBGRID_RESOLUTION,
        fineY: transform.fineY / UNIT_SUBGRID_RESOLUTION,
      });
    }

    const unitTraffic = focus && sampleUnitTraffic(deps, focus, unitPaths);
    const walkFieldStats = deps.walkFieldStats?.() ?? null;
    const builderReachStats = deps.builderReachStats?.() ?? null;
    const placementKnowledgeStats = deps.placementKnowledgeStats?.() ?? null;
    const aiSitePlacementStats = deps.aiSitePlacementStats?.() ?? null;
    const debug = capture.capture();
    const human = world.getState(TIER_3_SLOTS.pendingHumanCommands);
    return {
      tick: world.tick,
      tickDurationMs: debug?.metrics?.durationMs.total ?? 0,
      entityCount: debug?.entityCount ?? 0,
      pendingHumanCommands: Array.isArray(human) ? human.length : 0,
      pendingSystemCommands: deps.pendingSystemCommands(),
      unitPaths,
      ...(unitTraffic ? { unitTraffic } : {}),
      aiSummaries,
      coarseVsFine,
      ...(walkFieldStats ? { walkFields: { ...walkFieldStats } } : {}),
      ...(builderReachStats ? { builderReach: { ...builderReachStats } } : {}),
      ...(placementKnowledgeStats ? { placementKnowledge: { ...placementKnowledgeStats } } : {}),
      ...(aiSitePlacementStats ? { aiSitePlacement: { ...aiSitePlacementStats } } : {}),
    };
  };

  return { getDebugSnapshot };
}
