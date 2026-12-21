// Construction start (extracted from trainingMarketOps for the 500-LOC cap):
// eligibility is decided BEFORE the site exists (the build menu changes the
// moment a Wonder goes down), the charge goes through ownerConstructionCost,
// and from v0.3.126 a `queue` start APPENDS the new site to a builder already
// mid-build instead of tearing him off his current roof.

import type { EntityRef, Position } from 'civ-engine';

import type { BuildableBuildingType, UnitComponent } from '../types';
import { buildingFootprint } from './pureHelpers';
import type { GameWorld } from './pureHelpers';
import { canAfford, spendResources } from '../prototypeEconomyRules';
import { ownerConstructionCost } from './ownerCosts';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { planQueuedSite } from './queuedOrderRules';
import { endPatrol } from './patrolCommandOps';
import { garrisonedUnitToBuildingCodec, playerResourcesCodec, queuedEntityOrdersCodec, unitCommandsCodec } from './bridgeStateSerialize';
import type { UnitCommand } from './sharedTypes';

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

export function createConstructionStart(deps: {
  world: GameWorld;
  legacyReplay?: boolean;
  accessor: BridgeStateAccessor;
  mapWidth: number;
  mapHeight: number;
  getBuildOptions: (owner: number, unitType: UnitComponent['unitType']) => readonly BuildableBuildingType[];
  isPlacementBlocked: (
    x: number,
    y: number,
    w: number,
    h: number,
    type?: BuildableBuildingType,
    builderIds?: readonly number[],
  ) => boolean;
  addBuildingEntity: (owner: number, type: BuildableBuildingType, anchor: Position, complete: boolean) => number;
  getEntityRef: (id: number) => EntityRef | null;
  clearGathererOrder: (id: number) => void;
  setUnitCommand: (unitId: number, command: UnitCommand) => void;
  markOutOfBandRenderChange: () => void;
}) {
  const {
    world, accessor, mapWidth, mapHeight,
    getBuildOptions, isPlacementBlocked, addBuildingEntity, getEntityRef,
    clearGathererOrder, setUnitCommand, markOutOfBandRenderChange,
  } = deps;
  return function startConstructionWithBuildersDirect(
    builderIds: readonly number[],
    buildingType: BuildableBuildingType,
    anchor: Position,
    queue = false,
  ): boolean {
    if (builderIds.length === 0) return false;
    const primaryId = builderIds[0];
    const primary = world.getComponent<UnitComponent>(primaryId, 'unit');
    if (!primary) return false;

    // What a unit may build is the build MENU's answer, not a unit-type test —
    // a Fishing Ship builds Fish Traps out on the water, where no villager can
    // stand. The menu already refuses everything else.
    //
    // Every builder is decided HERE, before the site exists, because putting the
    // building down CHANGES the menu: `wonder` leaves it the moment the owner
    // has one, so re-asking after `addBuildingEntity` rejected every builder for
    // the Wonder they had just started and left it standing at zero progress
    // forever (the AI wonder-victory test hung on exactly that).
    const plans = new Map<number, NonNullable<ReturnType<typeof planQueuedSite>>>();
    const eligibleBuilderIds = builderIds.filter((id) => {
      if (!deps.legacyReplay) {
        if (accessor.get(garrisonedUnitToBuildingCodec).has(id)) return false;
        if (queue) {
          const plan = planQueuedSite(world, accessor, id);
          // Recheck after earlier commands in this tick, before spending.
          if (!plan) return false;
          plans.set(id, plan);
        }
      }
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      return unit !== undefined
        && unit.owner === primary.owner
        && getBuildOptions(unit.owner, unit.unitType).includes(buildingType);
    });
    if (eligibleBuilderIds.length === 0) return false;

    const clampedAnchor = {
      x: clamp(anchor.x, 0, mapWidth - 1),
      y: clamp(anchor.y, 0, mapHeight - 1),
    };
    const footprint = buildingFootprint(buildingType);
    // Reachability is re-asked HERE, not only in the validator, because the
    // validator runs at submit time and this runs a step later — and because a
    // shift-queued chain validates every site against the world as it was
    // before ANY of the chain went down, so foundation 1 can seal site 5
    // (register entry 2026-09-06). Charging for a foundation no builder can
    // walk to is the defect; this is the last place to refuse it.
    if (isPlacementBlocked(
      clampedAnchor.x,
      clampedAnchor.y,
      footprint.width,
      footprint.height,
      buildingType,
      eligibleBuilderIds,
    )) {
      return false;
    }

    const stockpile = accessor.get(playerResourcesCodec).get(primary.owner);
    if (!stockpile) return false;

    const cost = ownerConstructionCost(accessor, primary.owner, buildingType);
    if (!canAfford(stockpile, cost)) return false;

    spendResources(stockpile, cost);
    accessor.markDirty(playerResourcesCodec);
    const buildingId = addBuildingEntity(primary.owner, buildingType, clampedAnchor, false);
    const buildingRef = getEntityRef(buildingId);
    if (!buildingRef) {
      throw new Error(`Expected a current EntityRef for new ${buildingType} construction.`);
    }
    for (const id of eligibleBuilderIds) {
      if (!deps.legacyReplay) {
        const plan = plans.get(id);
        if (plan?.kind === 'mixed') {
          plan.chain.push({ target: buildingRef, garrison: false, forceAttack: false, build: true });
          accessor.mutate(queuedEntityOrdersCodec, m => m.set(id, plan.chain));
          continue;
        }
        if (plan?.kind === 'build') {
          plan.standing.queuedBuildRefs = [...plan.sites, buildingRef];
          accessor.markDirty(unitCommandsCodec);
          continue;
        }
        // Only an accepted replacement can retire an existing route.
        if (accessor.get(queuedEntityOrdersCodec).delete(id)) accessor.markDirty(queuedEntityOrdersCodec);
        endPatrol(accessor, id);
      } else if (queue) {
        const standing = accessor.get(unitCommandsCodec).get(id);
        if (standing?.type === 'build') {
          const queued = standing.queuedBuildRefs ?? [];
          if (queued.length < 8) {
            standing.queuedBuildRefs = [...queued, buildingRef];
            accessor.markDirty(unitCommandsCodec);
          }
          continue;
        }
      }
      clearGathererOrder(id);
      setUnitCommand(id, {
        type: 'build',
        target: clampedAnchor,
        buildingRef,
      });
    }
    markOutOfBandRenderChange();
    return true;
  }
}
