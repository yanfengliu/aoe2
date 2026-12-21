// Unit-transform + occupancy bookkeeping. The bridge owns
// `worldOccupancy`, the unit-transform components, and the world; these
// helpers wire them together so movement systems, scenario seeding, and
// the destroy/garrison paths share one occupancy-sync definition.

import { shipArrival } from './shipBerths';
import { isWaterUnit } from '../unitDomain';
import type { Position, SubcellSlotOffset } from 'civ-engine';
import type { SyncUnitResult, WorldOccupancy } from '../worldOccupancy';
import type {
  BuildingComponent,
  ResourceComponent,
  UnitComponent,
  UnitTransformComponent,
} from '../types';
import {
  buildingFootprint,
  clampUnitTransformToMap,
  getUnitTargetTransformForCell,
  gridPositionFromUnitTransform,
  isAtTarget,
  isUnitTransformAtTarget,
  stepUnitTransformToward,
  UNIT_SUBGRID_STEP_PER_TICK,
  type GameWorld,
} from './pureHelpers';
import { structureClaimKind } from '../passableStructures';
import { isConstructionStarted } from './unstartedFoundations';
import { unitCommandsCodec, constructionStatesCodec, monkCarriedRelicCodec, playerAgesCodec, playerCivilizationsCodec, researchedTechnologiesCodec } from './bridgeStateSerialize';
import {
  movementEntitlement,
  movementSpeedPercent,
  settleMovementCarry,
} from '../movementTechEffects';
import type { MovementLane } from './movementTrafficOps';
import type { UnitAttackFeedRuntime } from './bridgeState';
import { markUnitAttackMovementStartedForEntity } from './unitAttackAnimationFeed';
import { rebuildWorldOccupancy } from './occupancyRebuild';
import { relicHolder } from './relicGround';

type CivWorld = GameWorld;

// Spec §12.6 contract surface — worldOccupancy returns this and exposes
// `placeUnitForSpawn` / `getUnitSlotOffset` so spawn/movement layers consume
// the engine-allocated visual slot. Paths without live occupancy use the
// pureHelpers.
export interface TransformOpsDeps {
  water?: (x: number, y: number) => boolean;
  world: GameWorld;
  mapWidth: number;
  mapHeight: number;
  worldOccupancy: WorldOccupancy;
  tiles: number[][];
  // Phase 2D: every slot this factory reads is on the accessor; no bridgeState dep.
  accessor: import('./bridgeStateAccessor').BridgeStateAccessor;
  unitAttackFeed: UnitAttackFeedRuntime;
  isBootstrappingScenario: () => boolean;
}

export interface TransformOps {
  getUnitTransform(id: number, activeWorld?: CivWorld): UnitTransformComponent | null;
  getUnitTargetTransformForPosition(id: number, position: Position): UnitTransformComponent;
  syncUnitTransformToPosition(
    id: number,
    position: Position,
    activeWorld?: CivWorld,
  ): void;
  moveUnitOneSubgridStep(
    id: number,
    target: Position,
    activeWorld?: CivWorld,
    stepUnits?: number,
    lane?: MovementLane,
    preparedTransform?: UnitTransformComponent,
  ): Position | null;
  isUnitAtTarget(id: number, target: Position, activeWorld?: CivWorld): boolean;
  /** See worldOccupancy.notePassabilityChange. */ notePassabilityChange(): void;
  // Spec §12.7 lazy redirect: returns null if the unit found a free slot at
  // its arrival cell; returns a redirected cell when the unit is in overflow
  // and a free slot exists in a neighbor cell. Caller rewrites the move
  // command's target so movement does not re-aim at the original full target.
  resolveArrivalRedirect(unitId: number, arrivalCell: Position): Position | null;
  syncOccupancyForEntity(
    entity: number,
    activeWorld?: CivWorld,
    preferredUnitOffset?: SubcellSlotOffset,
  ): void;
  setPositionAndSyncOccupancy(
    entity: number,
    position: Position,
    activeWorld?: CivWorld,
  ): void;
  placeFreshSpawnUnit(entity: number, position: Position): Position | null;
  clearPositionAndSyncOccupancy(entity: number, activeWorld?: CivWorld): void;
  syncSpawnedEntityOccupancy(entity: number): void;
  rebuildWorldOccupancyFromWorld(): void;
}

export function createTransformOps(deps: TransformOpsDeps): TransformOps {
  const {
    world,
    mapWidth,
    mapHeight,
    worldOccupancy,
    tiles,
    accessor,
    unitAttackFeed,
    isBootstrappingScenario,
  } = deps;

  function getUnitTransform(
    id: number,
    activeWorld: CivWorld = world,
  ): UnitTransformComponent | null {
    return activeWorld.getComponent<UnitTransformComponent>(id, 'unitTransform') ?? null;
  }

  function getUnitTargetTransformForPosition(
    id: number,
    position: Position,
  ): UnitTransformComponent {
    return getUnitTargetTransformForCell(
      id,
      position,
      worldOccupancy.getUnitSlotOffset(id),
    );
  }

  function syncUnitTransformToPosition(
    id: number,
    position: Position,
    activeWorld: CivWorld = world,
  ): void {
    const transform = getUnitTransform(id, activeWorld);
    if (!transform) return;

    // Spec §12.6 visual non-overlap: snap to the engine-allocated slot
    // offset when one is available, otherwise fall back to the entity-id-
    // derived offset (early bootstrap, overflowed units, fixtures without
    // a worldOccupancy attached). Callers reach this from spawn-time and
    // move-arrival sites — both are stationary moments where snapping the
    // transform to the allocated slot produces visual non-overlap. This is
    // intentionally NOT called from `syncOccupancyForEntity` because that
    // path fires on every cell crossing during movement and snapping there
    // would teleport mid-flight sprites.
    const targetTransform = getUnitTargetTransformForPosition(id, position);
    const moved = transform.fineX !== targetTransform.fineX
      || transform.fineY !== targetTransform.fineY;
    activeWorld.setComponent(id, 'unitTransform', {
      ...transform,
      fineX: targetTransform.fineX,
      fineY: targetTransform.fineY,
    });
    if (moved) markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);
  }

  function syncOccupancyForEntity(
    entity: number,
    activeWorld: CivWorld = world,
    preferredUnitOffset?: SubcellSlotOffset,
  ): void {
    const position = activeWorld.getComponent<Position>(entity, 'position');
    if (!position) {
      worldOccupancy.release(entity);
      return;
    }

    const building = activeWorld.getComponent<BuildingComponent>(entity, 'building');
    if (building) {
      const construction = accessor.get(constructionStatesCodec).get(entity);
      const footprint = construction ?? buildingFootprint(building.buildingType);
      const kind = structureClaimKind(building.buildingType, isConstructionStarted(construction));
      worldOccupancy.syncBuilding(entity, position, footprint, kind);
      return;
    }

    if (activeWorld.getComponent<ResourceComponent>(entity, 'resource')) {
      // A relic in a Monk's hands stands on no ground (work 128, relicGround.ts):
      // it claims no cell, or its carrier would stand on blocked ground, and
      // every path search refuses a blocked start. Whoever ends the carry syncs
      // the relic again, which claims the cell it lands on.
      if (relicHolder(accessor, entity) !== null) {
        worldOccupancy.release(entity);
        return;
      }
      worldOccupancy.syncResource(entity, position);
      return;
    }

    if (activeWorld.getComponent<UnitComponent>(entity, 'unit')) {
      // Spec §12.6: syncUnit allocates a sub-tile slot via the engine's
      // SubcellOccupancyGrid. The transform is NOT snapped here because
      // this path runs every tick during movement (cell crossings) and
      // snapping fineX/fineY mid-flight would teleport the unit. The slot
      // offset is consumed lazily — `moveUnitOneSubgridStep` reads it via
      // `getUnitSlotOffset` so the unit aims at the allocated slot in its
      // target cell, and `placeFreshSpawnUnit` / `syncSpawnedEntityOccupancy`
      // do snap once at spawn time.
      const placement = worldOccupancy.syncUnit(entity, position, preferredUnitOffset);
      recordUnitPlacement(entity, placement, activeWorld);
      return;
    }

    worldOccupancy.release(entity);
  }

  function recordUnitPlacement(
    entity: number,
    placement: SyncUnitResult,
    activeWorld: CivWorld,
  ): void {
    const transform = getUnitTransform(entity, activeWorld);
    if (transform && placement.slotOffset) {
      if (
        transform.occupancySlotX !== placement.slotOffset.x
        || transform.occupancySlotY !== placement.slotOffset.y
        || transform.occupancySlotOverflow === true
      ) {
        const assignedTransform = {
          ...transform,
          occupancySlotX: placement.slotOffset.x,
          occupancySlotY: placement.slotOffset.y,
        };
        delete assignedTransform.occupancySlotOverflow;
        activeWorld.setComponent(entity, 'unitTransform', assignedTransform);
      }
    } else if (
      transform
      && (
        transform.occupancySlotX !== undefined
        || transform.occupancySlotY !== undefined
        || transform.occupancySlotOverflow !== true
      )
    ) {
      const withoutSlot = { ...transform, occupancySlotOverflow: true as const };
      delete withoutSlot.occupancySlotX;
      delete withoutSlot.occupancySlotY;
      activeWorld.setComponent(entity, 'unitTransform', withoutSlot);
    }
  }

  function setPositionAndSyncOccupancy(
    entity: number,
    position: Position,
    activeWorld: CivWorld = world,
  ): void {
    activeWorld.setPosition(entity, position);
    syncOccupancyForEntity(entity, activeWorld);
  }

  function placeFreshSpawnUnit(
    entity: number,
    position: Position,
  ): Position | null {
    // The Dock has already found open water with an exit. Use the same
    // claim as a freshly trained ship. The land fallback beaches it.
    const unit = world.getComponent<UnitComponent>(entity, 'unit');
    const placement = unit && isWaterUnit(unit.unitType)
      ? worldOccupancy.syncUnit(entity, position)
      : worldOccupancy.placeUnitForSpawn(entity, position);
    if (!placement) return null;
    world.setPosition(entity, placement.placedAt);
    recordUnitPlacement(entity, placement, world);
    syncUnitTransformToPosition(entity, placement.placedAt);
    return placement.placedAt;
  }

  function clearPositionAndSyncOccupancy(
    entity: number,
    activeWorld: CivWorld = world,
  ): void {
    markUnitAttackMovementStartedForEntity(unitAttackFeed, entity, activeWorld);
    worldOccupancy.release(entity);
    activeWorld.removeComponent(entity, 'position');
  }

  function syncSpawnedEntityOccupancy(entity: number): void {
    const syncSpawn = (): void => {
      syncOccupancyForEntity(entity);
      const position = world.getComponent<Position>(entity, 'position');
      if (position) {
        syncUnitTransformToPosition(entity, position);
      }
    };
    if (!isBootstrappingScenario()) {
      syncSpawn();
      return;
    }
    try {
      syncSpawn();
    } catch (err) {
      // Fresh-scenario validation owns the user-facing error for invalid
      // fixture spawns; suppress so the seed-named throw stays primary.
      // V4-15: log so unexpected errors surface in dev instead of being
      // silently swallowed under the bootstrap-mode umbrella.
      if (typeof console !== 'undefined') {
        console.warn('syncSpawnedEntityOccupancy suppressed during bootstrap', err);
      }
    }
  }

  function moveUnitOneSubgridStep(
    id: number,
    target: Position,
    activeWorld: CivWorld = world,
    stepUnits?: number,
    lane?: MovementLane,
    preparedTransform?: UnitTransformComponent,
  ): Position | null {
    const transform = preparedTransform ?? getUnitTransform(id, activeWorld);
    if (!transform) return null;

    // Movement-speed model (spec §12.5, clock retuned §12.4.2 v0.3.160): an
    // explicitly-passed stepUnits (the sheep site) bypasses the model; every
    // other mover — the 100% villager included — derives its per-tick grant
    // from base clock x techs + civ via the per-unit carry accumulator
    // (movementTechEffects). At 0.32 fine units/tick the base itself is
    // fractional, so there is no whole-step fast path any more: the carry
    // banks the sub-step entitlement (and whatever a waypoint/map clamp
    // doesn't let through) for everyone alike.
    let resolvedStepUnits = stepUnits ?? UNIT_SUBGRID_STEP_PER_TICK;
    let entitledHundredths: number | null = null;
    let perTickHundredths = Math.round(UNIT_SUBGRID_STEP_PER_TICK * 100);
    if (stepUnits === undefined) {
      const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
      const researched = unit
        ? accessor.get(researchedTechnologiesCodec).get(unit.owner)
        : undefined;
      const speedPercent = unit && researched
        ? movementSpeedPercent(researched, unit.unitType,
            accessor.get(playerCivilizationsCodec).get(unit.owner), accessor.get(playerAgesCodec).get(unit.owner) ?? 'dark-age',
            accessor.get(monkCarriedRelicCodec).has(id))
        : 100;
      const entitlement = movementEntitlement(
        transform.moveCarryHundredths ?? 0,
        UNIT_SUBGRID_STEP_PER_TICK,
        speedPercent,
      );
      resolvedStepUnits = entitlement.grantedSteps;
      entitledHundredths = entitlement.entitledHundredths;
      perTickHundredths = Math.round(UNIT_SUBGRID_STEP_PER_TICK * speedPercent);
    }

    const queue = typeof lane === 'object' ? lane : undefined;
    const laneAxis = typeof lane === 'string' ? lane : lane?.axis;
    const targetTransform = laneAxis
      ? getUnitTargetTransformForCell(id, queue?.cell ?? target, queue?.offset ?? { x: 0.5, y: 0.5 })
      : getUnitTargetTransformForPosition(id, target);
    const alignTarget = laneAxis === 'horizontal'
      ? { ...transform, fineY: targetTransform.fineY }
      : laneAxis === 'vertical'
        ? { ...transform, fineX: targetTransform.fineX }
        : targetTransform;
    const needsLaneAlignment = alignTarget.fineX !== transform.fineX
      || alignTarget.fineY !== transform.fineY;
    const stepped = stepUnitTransformToward(
      transform,
      needsLaneAlignment ? alignTarget : targetTransform,
      resolvedStepUnits,
    );
    const nextTransform = clampUnitTransformToMap(stepped, activeWorld.grid);
    const moved = nextTransform.fineX !== transform.fineX
      || nextTransform.fineY !== transform.fineY;
    let nextMoveCarryHundredths = transform.moveCarryHundredths;
    if (entitledHundredths !== null) {
      // Settle on ACTUAL movement (pre-assignment deltas) so a clamped step
      // banks its shortfall instead of losing it.
      const movedSteps = Math.abs(nextTransform.fineX - transform.fineX)
        + Math.abs(nextTransform.fineY - transform.fineY);
      nextMoveCarryHundredths = settleMovementCarry(entitledHundredths, movedSteps, perTickHundredths);
    }
    activeWorld.setComponent(id, 'unitTransform', {
      ...transform,
      fineX: nextTransform.fineX,
      fineY: nextTransform.fineY,
      ...(nextMoveCarryHundredths === undefined
        ? {}
        : { moveCarryHundredths: nextMoveCarryHundredths }),
    });
    if (moved) markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);

    const nextGridPosition = gridPositionFromUnitTransform(nextTransform, activeWorld.grid);
    const currentGridPosition = activeWorld.getComponent<Position>(id, 'position');
    if (
      !currentGridPosition
      || currentGridPosition.x !== nextGridPosition.x
      || currentGridPosition.y !== nextGridPosition.y
    ) {
      setPositionAndSyncOccupancy(id, nextGridPosition, activeWorld);
    }

    return nextGridPosition;
  }

  function isUnitAtTarget(
    id: number,
    target: Position,
    activeWorld: CivWorld = world,
  ): boolean {
    const transform = getUnitTransform(id, activeWorld);
    if (!transform) {
      const position = activeWorld.getComponent<Position>(id, 'position');
      return position ? isAtTarget(position, target) : false;
    }

    return isUnitTransformAtTarget(
      transform,
      id,
      target,
      worldOccupancy.getUnitSlotOffset(id),
    );
  }

  function resolveArrivalRedirect(unitId: number, arrivalCell: Position): Position | null {
    if (deps.water) {
      const unit = world.getComponent<UnitComponent>(unitId, 'unit');
      if (unit && isWaterUnit(unit.unitType)) {
        const orders = accessor.get(unitCommandsCodec);
        return shipArrival(world, worldOccupancy, deps.water, unitId, arrivalCell, orders);
      }
    }
    // No redirect when the unit holds a slot at the arrival cell.
    if (worldOccupancy.getUnitSlotOffset(unitId) !== null) {
      return null;
    }
    const freeCell = worldOccupancy.findNearestFreeUnitCell(unitId, arrivalCell);
    if (!freeCell) {
      return null;
    }
    if (freeCell.x === arrivalCell.x && freeCell.y === arrivalCell.y) {
      // The arrival cell itself reports free for this entity (the entity is
      // currently in overflow there). Rebind now, but return the same target
      // so the command stays active until the fine root converges on the new
      // slot at the normal movement bound; the arrival path must not snap.
      syncOccupancyForEntity(unitId);
      return { ...arrivalCell };
    }
    return freeCell;
  }

  return {
    getUnitTransform,
    getUnitTargetTransformForPosition,
    syncUnitTransformToPosition,
    moveUnitOneSubgridStep,
    isUnitAtTarget,
    notePassabilityChange: () => { worldOccupancy.notePassabilityChange(); },
    resolveArrivalRedirect,
    syncOccupancyForEntity,
    setPositionAndSyncOccupancy,
    placeFreshSpawnUnit,
    clearPositionAndSyncOccupancy,
    syncSpawnedEntityOccupancy,
    rebuildWorldOccupancyFromWorld: () => rebuildWorldOccupancy({
      world, mapWidth, mapHeight, worldOccupancy, tiles, getUnitTransform, syncOccupancyForEntity,
    }),
  };
}
