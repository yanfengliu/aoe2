// Human commands check selection, ownership and the running match before
// admission. The HUD gets an immediate answer. Engine submission, recording
// and the authoritative gameplay checks happen at the next eligible tick.

import { boardingParty } from './transportOrders';
import { stopSelected } from './stopUnit';
import { issueSelectedRelicDrop } from './dropRelic';
import { admitHumanCommand } from './humanCommandBoundary';
import type { Position } from 'civ-engine';
import { TRAINABLE_UNITS_BY_BUILDING } from '../buildingProductionTables';
import type { UnitStance } from '../unitStance';
import type { UnitFormation } from '../unitFormation';
import { createFormationPlanner } from './formationPlanning';
import { unitFormationsCodec } from './bridgeStateSerialize';
import type {
  ActionType, GarrisonRelease,
  BuildingComponent,
  MarketActionType,
  ResearchableTechnologyType,
  TrainableUnitType,
} from '../types';
import { clamp, type GameWorld } from './pureHelpers';
import { resourcesMissing } from '../prototypeEconomyRules';
import { ownerResearchCost, ownerTrainingCost } from './ownerCosts';
import { createIdleVillagerOps } from './idleVillagerOps';
import { createIdleMilitaryOps } from './idleMilitaryOps';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { constructionStatesCodec, playerResourcesCodec } from './bridgeStateSerialize';

export interface HumanInputOpsDeps {
  world: GameWorld;
  humanPlayerId: number;
  mapWidth: number;
  mapHeight: number;
  // Phase 2D: constructionStates migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  placementMode: { current: import('../types').BuildableBuildingType | null };
  isMatchRunning: () => boolean;
  getSelectedEntityId: () => number | null;
  getSelectedEntityIds: () => number[];
  selectUnitsByIds: (ids: number[]) => boolean;
  isGarrisonedUnit: (id: number) => boolean;
  getSelectedOwnedSheepIds: () => number[];
  getSelectedHumanUnitIds: () => number[];
  isEntityVisibleToHuman: (id: number) => boolean;
  enqueueRejection: (reason: string) => void;
  /** Null when every selected unit can reach the ordered cell; otherwise the
   *  sentence the player gets instead of silence (moveDestinationSearch.ts). */
  describeWalkOrderReach: (unitIds: readonly number[], target: Position) => string | null;
  issueUnitMoveCommand: (unitId: number, target: Position, queue?: boolean) => boolean;
  issueUnitAttackMoveCommand: (unitId: number, target: Position) => boolean;
  issueUnitPatrolCommand: (unitId: number, target: Position) => boolean;
  issueUnitContextCommand: (unitId: number, target: Position, garrison?: boolean) => boolean;
  issueUnitContextCommandAtEntity: (unitId: number, targetEntityId: number, garrison?: boolean, forceAttack?: boolean, queue?: boolean) => boolean;
  issueSheepMoveCommand: (sheepId: number, target: Position) => boolean;
  // Spec §12.7 eager pre-reservation: when N units are commanded together to
  // a single target, allocate distinct cells via spiral fill so multiple
  // arrivals don't pile into the same cell and detour through lazy redirect.
  allocateGroupMoveTargets: (
    unitIds: ReadonlyArray<number>,
    targetCenter: Position,
    /** M6 formations (spec §9.5): one preferred cell per unit, same order. */
    preferredCells?: ReadonlyArray<Position> | null,
  ) => Position[];
}

export interface HumanInputOps {
  countIdleVillagers(): number;
  selectNextIdleVillager(): boolean;
  countIdleMilitary(): number; selectNextIdleMilitary(): boolean;
  issueMoveCommand(x: number, y: number, options?: { queue?: boolean }): boolean;
  issueContextCommand(x: number, y: number, garrison?: boolean, queue?: boolean): boolean;
  issueContextCommandAtEntityInternal(entityId: number, garrison?: boolean, forceAttack?: boolean, queue?: boolean): boolean;
  queueTrainUnit(unitType: TrainableUnitType): boolean;
  queueResearch(technologyType: ResearchableTechnologyType): boolean;
  issueDropOffResources(): boolean;
  issueDropRelic(): boolean;
  issueStop(): boolean;
  issueSeekShelter(): boolean;
  issueAction(actionType: ActionType, release?: GarrisonRelease): boolean;
  setSelectionStance(stance: UnitStance): boolean;
  setSelectionFormation(formation: UnitFormation): boolean;
  issueAttackMoveCommand(x: number, y: number): boolean;
  issueAttackGroundCommand(x: number, y: number): boolean;
  issuePatrolCommand(x: number, y: number): boolean;
  issueMarketAction(actionType: MarketActionType): boolean;
}

export function createHumanInputOps(deps: HumanInputOpsDeps): HumanInputOps {
  const {
    world, humanPlayerId, mapWidth, mapHeight, accessor, placementMode,
    isMatchRunning,
    getSelectedEntityId, getSelectedEntityIds, selectUnitsByIds, isGarrisonedUnit,
    getSelectedOwnedSheepIds, getSelectedHumanUnitIds, isEntityVisibleToHuman,
    enqueueRejection,
    describeWalkOrderReach,
    issueUnitMoveCommand,
    issueUnitAttackMoveCommand,
    issueUnitPatrolCommand,
    issueUnitContextCommand,
    issueUnitContextCommandAtEntity,
    issueSheepMoveCommand,
    allocateGroupMoveTargets,
  } = deps;

  // A walk order the game cannot carry out used to be accepted and dropped in
  // silence — the standing loop lost a whole 93-minute match to it. Answered
  // where the player gave the order, like the placement validator.
  function sayIfUnreachable(unitIds: readonly number[], target: Position): void {
    const reason = describeWalkOrderReach(unitIds, target);
    if (reason !== null) enqueueRejection(reason);
  }

  const planFormation = createFormationPlanner({
    world,
    formationOf: (unitId) => accessor.get(unitFormationsCodec).get(unitId),
  });

  function issueMoveCommand(x: number, y: number, options?: { queue?: boolean }): boolean {
    if (!isMatchRunning()) return false;

    const ownedSheepIds = getSelectedOwnedSheepIds();
    const selectedUnitIds = getSelectedHumanUnitIds();
    if (ownedSheepIds.length === 0 && selectedUnitIds.length === 0) return false;

    placementMode.current = null;
    if (options?.queue) {
      // The append rides the RECORDED unit.move stream (queue flag): FIFO
      // processing lands the plain click first; replays reproduce the chain.
      const target: Position = { x: clamp(x, 0, mapWidth - 1), y: clamp(y, 0, mapHeight - 1) };
      let didQueue = false;
      for (const id of boardingParty(world, selectedUnitIds, target)) {
        const accepted = issueUnitMoveCommand(id, target, true);
        didQueue = accepted || didQueue;
      }
      return didQueue;
    }
    sayIfUnreachable(selectedUnitIds, { x: clamp(x, 0, mapWidth - 1), y: clamp(y, 0, mapHeight - 1) });
    let didIssue = false;
    if (selectedUnitIds.length === 1) {
      // Spec §12.7 single-unit move: issue the move directly. Pathfinding
      // handles blocked / resource targets ("stop at closest reachable
      // cell"); the move-arrival handler applies the lazy-redirect rule
      // when the unit lands in a cell with no free slot.
      const id = selectedUnitIds[0]!;
      didIssue = issueUnitMoveCommand(id, { x, y }) || didIssue;
    } else if (selectedUnitIds.length > 1) {
      // Spec §12.7 group pre-reservation: one distinct spiral-fill cell per
      // unit, so a commanded band never piles into one cell and lazy-redirects.
      // The spiral skips whole-cell-blocked tiles; resource/building targets
      // route through `issueContextCommand`, never this path.
      const targetCenter: Position = {
        x: clamp(x, 0, mapWidth - 1),
        y: clamp(y, 0, mapHeight - 1),
      };
      const { orderedIds, preferredCells } = planFormation(selectedUnitIds, targetCenter);
      const allocations = allocateGroupMoveTargets(orderedIds, targetCenter, preferredCells);
      for (let i = 0; i < orderedIds.length; i += 1) {
        const target = allocations[i] ?? targetCenter;
        const id = orderedIds[i]!;
        didIssue = issueUnitMoveCommand(id, target) || didIssue;
      }
    }
    for (const sheepId of ownedSheepIds) {
      didIssue = issueSheepMoveCommand(sheepId, { x, y }) || didIssue;
    }
    return didIssue;
  }

  function issueContextCommand(x: number, y: number, garrison = false, queue = false): boolean {
    if (!isMatchRunning()) return false;

    const selectedEntityId = getSelectedEntityId();
    if (selectedEntityId !== null) {
      const building = world.getComponent<BuildingComponent>(selectedEntityId, 'building');
      if (building && building.owner === humanPlayerId && getSelectedEntityIds().length === 1) {
        if (!TRAINABLE_UNITS_BY_BUILDING.has(building.buildingType)) return false;
        // The handler applies this rally point at the next live tick.
        const result = admitHumanCommand(world, 'building.setRallyPoint', {
          buildingId: selectedEntityId,
          ...(queue && { queue }),
          target: {
            x: clamp(x, 0, mapWidth - 1),
            y: clamp(y, 0, mapHeight - 1),
          },
        });
        if (result.accepted) {
          placementMode.current = null;
          return true;
        }
        return false;
      }
    }

    if (queue) return issueMoveCommand(x, y, { queue });
    const ownedSheepIds = getSelectedOwnedSheepIds();
    const selectedUnitIds = getSelectedHumanUnitIds();
    if (ownedSheepIds.length === 0 && selectedUnitIds.length === 0) return false;

    const target = {
      x: clamp(x, 0, mapWidth - 1),
      y: clamp(y, 0, mapHeight - 1),
    };
    placementMode.current = null;
    let didIssue = false;
    for (const unitId of boardingParty(world, selectedUnitIds, target)) {
      didIssue = issueUnitContextCommand(unitId, target, garrison) || didIssue;
    }
    for (const sheepId of ownedSheepIds) {
      didIssue = issueSheepMoveCommand(sheepId, target) || didIssue;
    }
    return didIssue;
  }

  function issueContextCommandAtEntityInternal(entityId: number, garrison = false, forceAttack = false, queue = false): boolean {
    if (!isMatchRunning()) return false;

    const targetPosition = world.getComponent<Position>(entityId, 'position');
    if (!targetPosition) return false;

    if (!isEntityVisibleToHuman(entityId)) {
      enqueueRejection('Target not visible.');
      return false;
    }

    const selectedEntityId = getSelectedEntityId();
    if (selectedEntityId === null) return false;

    const building = world.getComponent<BuildingComponent>(selectedEntityId, 'building');
    if (building && building.owner === humanPlayerId && getSelectedEntityIds().length === 1) {
      if (!TRAINABLE_UNITS_BY_BUILDING.has(building.buildingType)) return false;
      // Phase 1B (building.setRallyPoint): same shape as the cell-based
      // rally-point branch in issueContextCommand.
      const result = admitHumanCommand(world, 'building.setRallyPoint', {
        buildingId: selectedEntityId,
        ...(queue && { queue }),
        target: {
          x: clamp(targetPosition.x, 0, mapWidth - 1),
          y: clamp(targetPosition.y, 0, mapHeight - 1),
        },
      });
      if (result.accepted) {
        placementMode.current = null;
        return true;
      }
      return false;
    }

    const ownedSheepIds = getSelectedOwnedSheepIds();
    const selectedUnitIds = getSelectedHumanUnitIds();
    if (ownedSheepIds.length === 0 && selectedUnitIds.length === 0) return false;

    placementMode.current = null;
    let didIssue = false;
    for (const unitId of boardingParty(world, selectedUnitIds, targetPosition, entityId)) {
      didIssue =
        issueUnitContextCommandAtEntity(unitId, entityId, garrison, forceAttack, queue) || didIssue;
    }
    for (const sheepId of ownedSheepIds) {
      didIssue = issueSheepMoveCommand(sheepId, targetPosition) || didIssue;
    }
    return didIssue;
  }

  // Report affordability now. Only the handler may charge the stockpile.
  function queueTrainUnit(unitType: TrainableUnitType): boolean {
    if (!isMatchRunning()) return false;

    const selectedEntityId = getSelectedEntityId();
    if (selectedEntityId === null) return false;

    // The validator does not know `humanPlayerId`, so the ownership check
    // stays at HUD time. Pre-1B parity: a non-owned building selection
    // returns false silently (no toast).
    const building = world.getComponent<BuildingComponent>(selectedEntityId, 'building');
    if (!building || building.owner !== humanPlayerId) return false;

    const result = admitHumanCommand(world, 'queue.train', {
      buildingId: selectedEntityId,
      unitType,
    });
    if (!result.accepted) {
      if (result.code === 'under_construction') {
        enqueueRejection('Building is still under construction.');
      } else if (result.code === 'insufficient_resources') {
        const stockpile = accessor.get(playerResourcesCodec).get(humanPlayerId);
        // The price the validator just refused on, so the toast names a
        // resource that really is short — never one a discount already covers.
        const missing = stockpile
          ? resourcesMissing(stockpile, ownerTrainingCost(accessor, humanPlayerId, unitType))
          : null;
        enqueueRejection(missing ? `Not enough ${missing}.` : 'Cannot train that unit here.');
      } else {
        enqueueRejection('Cannot train that unit here.');
      }
      return false;
    }
    return true;
  }

  // A competing technology can still take the slot before execution.
  function queueResearch(technologyType: ResearchableTechnologyType): boolean {
    if (!isMatchRunning()) return false;

    const selectedEntityId = getSelectedEntityId();
    if (selectedEntityId === null) return false;

    const building = world.getComponent<BuildingComponent>(selectedEntityId, 'building');
    if (!building || building.owner !== humanPlayerId) return false;

    const result = admitHumanCommand(world, 'queue.research', {
      buildingId: selectedEntityId,
      technologyType,
    });
    if (!result.accepted) {
      if (result.code === 'under_construction') {
        enqueueRejection('Building is still under construction.');
      } else if (result.code === 'insufficient_resources') {
        const stockpile = accessor.get(playerResourcesCodec).get(humanPlayerId);
        const missing = stockpile
          ? resourcesMissing(stockpile, ownerResearchCost(world, accessor, humanPlayerId, technologyType))
          : null;
        enqueueRejection(missing ? `Not enough ${missing}.` : 'Cannot research that here.');
      } else {
        // agent-affordances A1: pass the validator's actionable reason
        // (e.g. the age-up prerequisite count) through to the toast.
        enqueueRejection(result.message ?? 'Cannot research that here.');
      }
      return false;
    }
    return true;
  }

  // M6 control: "go here and fight what you meet" for the whole selection.
  // Group targets are spiral-allocated exactly like a plain move, so a band
  // of units spreads out at the destination instead of stacking.
  // M6 control: "pace this line and fight what you meet". Unlike an
  // attack-move the ROUTE outlives the walk, so the unit keeps going after a
  // fight — see patrolRoute.ts.
  // Patrol and attack-move share the formation-planned group shape; attack-
  // ground converges every unit on the SAME cell (converging fire is the
  // point) and lets the validator skip ineligible units in a mixed selection.
  function issueFormationOrderToSelection(
    x: number,
    y: number,
    perUnit: (id: number, target: Position) => boolean,
  ): boolean {
    if (!isMatchRunning()) return false;
    const selectedUnitIds = getSelectedHumanUnitIds();
    if (selectedUnitIds.length === 0) return false;
    const targetCenter: Position = {
      x: clamp(x, 0, mapWidth - 1),
      y: clamp(y, 0, mapHeight - 1),
    };
    sayIfUnreachable(selectedUnitIds, targetCenter);
    const { orderedIds, preferredCells } = planFormation(selectedUnitIds, targetCenter);
    const allocations = allocateGroupMoveTargets(orderedIds, targetCenter, preferredCells);
    let didIssue = false;
    for (let i = 0; i < orderedIds.length; i += 1) {
      const id = orderedIds[i]!;
      const target = allocations[i] ?? targetCenter;
      didIssue = perUnit(id, target) || didIssue;
    }
    return didIssue;
  }

  const issuePatrolCommand = (x: number, y: number): boolean =>
    issueFormationOrderToSelection(x, y, issueUnitPatrolCommand);

  const issueAttackMoveCommand = (x: number, y: number): boolean =>
    issueFormationOrderToSelection(x, y, issueUnitAttackMoveCommand);

  const issueAttackGroundCommand = (x: number, y: number): boolean =>
    issueFormationOrderToSelection(x, y, (id) =>
      admitHumanCommand(world, 'unit.attackGround', {
        unitId: id,
        target: { x: clamp(x, 0, mapWidth - 1), y: clamp(y, 0, mapHeight - 1) },
      }).accepted);

  // M6 control: set the stance of every owned unit in the selection. Routes
  // through the recorded command channel so a replay reproduces the change.
  function setSelectionStance(stance: UnitStance): boolean {
    if (!isMatchRunning()) return false;
    const unitIds = getSelectedHumanUnitIds();
    if (unitIds.length === 0) return false;
    return admitHumanCommand(world, 'unit.stance', { unitIds, stance }).accepted;
  }

  // M6 control: set the formation of every owned unit in the selection. Same
  // recorded-command path as stance, for the same reason — it changes where
  // the unit stands on later orders, so a replay must see it.
  function setSelectionFormation(formation: UnitFormation): boolean {
    if (!isMatchRunning()) return false;
    const unitIds = getSelectedHumanUnitIds();
    if (unitIds.length === 0) return false;
    return admitHumanCommand(world, 'unit.formation', { unitIds, formation }).accepted;
  }

  function issueDropRelic(): boolean {
    return isMatchRunning() && issueSelectedRelicDrop(world, accessor, getSelectedHumanUnitIds(), enqueueRejection);
  }

  function issueSeekShelter(): boolean {
    if (!isMatchRunning()) return false;
    let accepted = false;
    let refusal: string | undefined;
    for (const unitId of getSelectedHumanUnitIds()) {
      if (world.getComponent(unitId, 'unit')?.unitType !== 'villager') continue;
      const actor = world.getEntityRef(unitId);
      if (!actor) continue;
      const result = admitHumanCommand(world, 'unit.seekShelter', { unitId, unitGeneration: actor.generation });
      if (result.accepted) accepted = true;
      else refusal = result.message;
    }
    if (!accepted && refusal) enqueueRejection(refusal);
    return accepted;
  }

  function issueDropOffResources(): boolean {
    if (!isMatchRunning()) return false;
    let accepted = false;
    let loaded = false;
    for (const unitId of getSelectedHumanUnitIds()) {
      if (!world.getComponent(unitId, 'gatherer')?.carriedAmount) continue;
      loaded = true;
      if (admitHumanCommand(world, 'unit.dropOff', { unitId }).accepted) accepted = true;
    }
    if (loaded && !accepted) enqueueRejection('Build a place to drop off these resources.');
    return accepted;
  }

  // The validator has no humanPlayerId, so enforce ownership here.
  function issueAction(actionType: ActionType, release?: GarrisonRelease): boolean {
    if (!isMatchRunning()) return false;

    const selectedEntityId = getSelectedEntityId();
    if (selectedEntityId === null) return false;

    const building = world.getComponent<BuildingComponent>(selectedEntityId, 'building');
    if (!building || building.owner !== humanPlayerId) return false;
    const supported: ActionType[] = ['ungarrison', 'ring-town-bell', 'back-to-work', 'remove-gather-point'];
    if (!supported.includes(actionType)) return false;
    if (actionType === 'remove-gather-point' && !TRAINABLE_UNITS_BY_BUILDING.has(building.buildingType)) return false;
    return admitHumanCommand(world, 'building.action', {
      buildingId: selectedEntityId,
      actionType, ...(release === undefined ? {} : { release }),
    }).accepted;
  }

  // Validate a completed Market now. The handler rechecks affordability
  // at the exchange rate in force when the order reaches it.
  function issueMarketAction(actionType: MarketActionType): boolean {
    if (!isMatchRunning()) return false;

    const selectedEntityId = getSelectedEntityId();
    const building =
      selectedEntityId !== null
        ? world.getComponent<BuildingComponent>(selectedEntityId, 'building')
        : undefined;
    const construction =
      selectedEntityId !== null
        ? accessor.get(constructionStatesCodec).get(selectedEntityId)
        : undefined;
    const selectionIsMarket =
      !!building
      && building.owner === humanPlayerId
      && building.buildingType === 'market'
      && (!construction || construction.isComplete);
    if (!selectionIsMarket) {
      enqueueRejection('Market trade rejected. Check resources and selection.');
      return false;
    }

    const result = admitHumanCommand(world, 'market.action', {
      playerId: humanPlayerId,
      actionType,
    });
    if (!result.accepted) {
      enqueueRejection('Market trade rejected. Check resources and selection.');
      return false;
    }
    return true;
  }

  const idleDeps = { world, accessor, humanPlayerId, isGarrisonedUnit, selectUnitsByIds };
  const { countIdleVillagers, selectNextIdleVillager } = createIdleVillagerOps(idleDeps);
  const { countIdleMilitary, selectNextIdleMilitary } = createIdleMilitaryOps(idleDeps);

  return {
    countIdleVillagers, selectNextIdleVillager,
    countIdleMilitary, selectNextIdleMilitary,
    issueMoveCommand, issueContextCommand, issueContextCommandAtEntityInternal,
    queueTrainUnit, queueResearch, issueAction,
    issueStop: () => isMatchRunning() && stopSelected(world, getSelectedHumanUnitIds()),
    setSelectionStance, setSelectionFormation, issueDropOffResources, issueDropRelic, issueSeekShelter,
    issueAttackMoveCommand, issueAttackGroundCommand, issuePatrolCommand,
    issueMarketAction,
  };
}
