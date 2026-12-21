// Command handler + validator registration site (DESIGN v17 §6.2 / §6.4).
//
// Phase 1A scaffolding: function exists and is called from `wireBridgeOps`,
// but no handlers were registered. Each Phase 1B commit adds one validator
// + handler pair (15 commands total per §6.1). Phase 3A will add a parallel
// call site in `wireReplaySystems` so the replay world re-registers the
// same handlers.
//
// Handlers run during `processCommands` at the START of the next step
// (`world.ts:1671` — NOT same-tick). Validators run synchronously inside
// `submitWithResult` BEFORE the queue accepts the command.
//
// Per civ-engine `CommandValidationResult`:
//  - `true`: accept.
//  - `false`: reject generically.
//  - `{ code, message, ... }` (CommandValidationRejection): reject with details.
//  - `null`: INVALID — civ-engine's normalizer throws.
//
// Per civ-engine `CommandSubmissionResult`:
//  - `{ accepted: true, code, message, details?, tick, sequence }`: accepted into queue.
//  - `{ accepted: false, code, message, details? }`: rejected by validator.
//
// Per civ-engine `CommandExecutionResult`:
//  - `{ executed: true, code: 'executed', ... }`: handler ran without throwing.
//  - `{ executed: false, code: 'missing_handler' | ... }`: handler failed.

import type { GameCommands } from '../commands';
import { registerStop } from './stopUnit';
import { registerRelicDrop } from './dropRelic';
import { registerDropOff } from '../handlers/unit/unitDropOff';
import type { Position } from 'civ-engine';
import {
  makeUnitAttackMoveHandler,
  makeUnitAttackMoveValidator,
} from '../handlers/unit/unitAttackMoveHandler';
import {
  makeUnitPatrolHandler,
  makeUnitPatrolValidator,
} from '../handlers/unit/unitPatrolHandler';
import {
  makeUnitStanceHandler,
  makeUnitStanceValidator,
} from '../handlers/unit/unitStanceHandler';
import {
  makeUnitFormationHandler,
  makeUnitFormationValidator,
} from '../handlers/unit/unitFormationHandler';

import type { GameWorld } from './pureHelpers';
import type {
  BuildableBuildingType,
  GathererComponent,
  UnitComponent,
  MarketActionType,
  ResearchableTechnologyType,
  TrainableUnitType,
} from '../types';
import { unitMoveValidator } from '../handlers/unit/unitMoveValidator';
import { entityDeleteValidator, makeEntityDeleteHandler } from '../handlers/entityDeleteHandler';
import { unitAttackGroundValidator, makeUnitAttackGroundHandler } from '../handlers/unit/unitAttackGroundHandler';
import { makeUnitMoveHandler } from '../handlers/unit/unitMoveHandler';
import { unitAttackValidator } from '../handlers/unit/unitAttackValidator';
import { makeUnitAttackHandler } from '../handlers/unit/unitAttackHandler';
import { unitGatherValidator } from '../handlers/unit/unitGatherValidator';
import { makeUnitAutoGatherValidator } from '../handlers/unit/unitAutoGatherValidator';
import { makeUnitGatherHandler } from '../handlers/unit/unitGatherHandler';
import { unitContextValidator } from '../handlers/unit/unitContextValidator';
import { makeUnitContextHandler } from '../handlers/unit/unitContextHandler';
import { unitContextAtEntityValidator } from '../handlers/unit/unitContextAtEntityValidator';
import { makeUnitContextAtEntityHandler } from '../handlers/unit/unitContextAtEntityHandler';
import { sheepMoveValidator } from '../handlers/sheep/sheepMoveValidator';
import { makeSheepMoveHandler } from '../handlers/sheep/sheepMoveHandler';
import { monkContextAtEntityValidator } from '../handlers/monk/monkContextAtEntityValidator';
import { makeMonkContextAtEntityHandler } from '../handlers/monk/monkContextAtEntityHandler';
import { makeQueueTrainValidator, type QueueTrainValidatorDeps } from '../handlers/queue/queueTrainValidator';
import { makeQueueTrainHandler } from '../handlers/queue/queueTrainHandler';
import {
  makeQueueResearchValidator,
  type QueueResearchValidatorDeps,
} from '../handlers/queue/queueResearchValidator';
import { makeQueueResearchHandler } from '../handlers/queue/queueResearchHandler';
import {
  makeMarketActionValidator,
  type MarketActionValidatorDeps,
} from '../handlers/market/marketActionValidator';
import { makeMarketActionHandler } from '../handlers/market/marketActionHandler';
import {
  makeBuildingPlaceConfirmValidator,
  type BuildingPlaceConfirmValidatorDeps,
} from '../handlers/building/buildingPlaceConfirmValidator';
import { makeBuildingPlaceConfirmHandler } from '../handlers/building/buildingPlaceConfirmHandler';
import {
  makeBuildingSetRallyPointValidator,
  type BuildingSetRallyPointValidatorDeps,
} from '../handlers/building/buildingSetRallyPointValidator';
import { makeBuildingSetRallyPointHandler } from '../handlers/building/buildingSetRallyPointHandler';
import {
  makeBuildingActionValidator,
  type BuildingActionValidatorDeps,
} from '../handlers/building/buildingActionValidator';
import { canFinishSite } from './queuedOrderRules';
import { isPlayerTaskedVillager } from './gatherCarryOn';
import { aiStatesCodec, garrisonedUnitToBuildingCodec, rallyPointsCodec, unitCommandsCodec } from './bridgeStateSerialize';
import { makeBuildingActionHandler } from '../handlers/building/buildingActionHandler';
import {
  makeTrebuchetPackValidator,
  type TrebuchetPackValidatorDeps,
} from '../handlers/trebuchet/trebuchetPackValidator';
import { makeTrebuchetPackHandler } from '../handlers/trebuchet/trebuchetPackHandler';
import {
  makeTrebuchetUnpackValidator,
  type TrebuchetUnpackValidatorDeps,
} from '../handlers/trebuchet/trebuchetUnpackValidator';
import { makeTrebuchetUnpackHandler } from '../handlers/trebuchet/trebuchetUnpackHandler';

export interface CommandHandlerDeps {
  landing: import('./relicGround').RelicLandingDeps;
  syncOccupancyForEntity: (id: number) => void;
  markOutOfBandRenderChange: () => void;
  legacyReplay?: boolean;
  clearUnitCommand: (id: number) => void;
  clearGathererOrder: (id: number) => void;
  clearMonkTask: (id: number) => void;
  // Phase 2D: accessor for migrated slots (currently rallyPoints; expand
  // as more slots migrate).
  accessor: import('./bridgeStateAccessor').BridgeStateAccessor;
  // Phase 1B (unit.move): direct-mutation helper used by the unit.move
  // handler so live + replay + deterministic-system paths all execute
  // identical code (per DESIGN v17 §6.4 B1 fix).
  setUnitMoveCommandDirect: (unitId: number, target: Position) => boolean;
  appendMoveWaypointDirect: (unitId: number, target: Position) => boolean;
  destroyUnitEntity: (id: number) => void;
  destroyBuildingEntity: (id: number) => void;
  // M6 control (unit.stance): who is issuing, and the direct writer.
  humanPlayerId: number;
  reportRefusal?: (message: string) => void;
  setUnitStance: (unitId: number, stance: import('../unitStance').UnitStance) => void;
  setUnitFormation: (
    unitId: number,
    formation: import('../unitFormation').UnitFormation,
  ) => void;
  setUnitAttackMoveCommandDirect: (unitId: number, target: Position) => boolean;
  setUnitAttackGroundCommandDirect: (unitId: number, target: Position) => boolean;
  setUnitPatrolCommandDirect: (unitId: number, target: Position) => boolean;
  // Phase 1B (unit.attack): same pattern.
  setUnitAttackCommandDirect: (
    unitId: number,
    targetEntityId: number,
    targetEntityKind: 'unit' | 'building' | 'resource',
  ) => boolean;
  // Phase 1B (unit.gather): same pattern.
  setUnitGatherCommandDirect: (unitId: number, resourceId: number) => boolean;
  // Phase 1B (unit.context): routing helper. Reads world state and
  // dispatches to garrison/attack/gather/move via the corresponding
  // direct helpers. Non-monk only — monk path is handled by the bridge
  // facade BEFORE submission.
  routeUnitContextCommandDirect: (unitId: number, target: Position, allowGarrison: boolean) => boolean;
  // Phase 1B (unit.contextAtEntity): same shape as unit.context but
  // keyed on entity id.
  routeUnitContextAtEntityCommandDirect: (unitId: number, targetEntityId: number, allowGarrison: boolean) => boolean;
  // Shift-queued entity orders (v0.3.141): chain surface for the handler.
  queuedOrders: import('./queuedEntityOrderOps').QueuedEntityOrderOps;
  // Phase 1B (sheep.move).
  setSheepMoveCommandDirect: (sheepId: number, target: Position) => boolean;
  // Phase 1B (monk.contextAtEntity): routing helper. Reads the monk + target
  // afresh, dispatches to setMonkTask (heal/convert/pickup/deposit) or
  // setUnitMoveCommandDirect (move-fallback). Lives in unitCommandOps.
  routeMonkContextAtEntityCommandDirect: (monkId: number, targetEntityId: number) => boolean;
  // Phase 1B (queue.train): authoritative-resolution helper. Pre-1B
  // `enqueueTraining` body — does structural + affordability re-checks +
  // spendResources + queue mutation atomically. Returns false on stale-
  // state miss (e.g., two queue.train commands in same frame whose total
  // cost exceeds the stockpile — second handler silently no-ops).
  enqueueTrainingDirect: (buildingId: number, unitType: TrainableUnitType) => boolean;
  // Validator deps for `queue.train` (validators read mutable state — must
  // be threaded so they see the same constructionStates / playerResources
  // / getTrainOptions the bridge uses).
  queueTrainValidatorDeps: QueueTrainValidatorDeps;
  // Phase 1B (queue.research): same shape as queue.train — authoritative
  // helper + validator deps. Validator additionally checks the in-flight
  // tech set so a same-frame batch of two `queue.research` commands for
  // the same tech accepts BOTH at validator time (pre-spend stockpile +
  // pre-add tech set) and the second silently no-ops at handler time.
  enqueueResearchDirect: (
    buildingId: number,
    technologyType: ResearchableTechnologyType,
  ) => boolean;
  queueResearchValidatorDeps: QueueResearchValidatorDeps;
  // Phase 1B (market.action): authoritative trade helper. Re-checks market
  // ownership + affordability + applies the trade atomically. Silent no-op
  // on stale-state miss (same B2 trade-off as queue.train / queue.research).
  executeMarketActionDirect: (playerId: number, actionType: MarketActionType) => boolean;
  // Tribute (spec §6.8): the executor IS the validator — it re-checks
  // everything and moves nothing on a miss, so the command layer only needs
  // the structural pre-screen submitWithResult gives every command.
  executeTributeDirect: (
    playerId: number,
    toPlayerId: number,
    resource: import('../types').EconomyResourceKind,
    amount: number,
  ) => boolean;
  marketActionValidatorDeps: MarketActionValidatorDeps;
  // Phase 1B (building.placeConfirm): authoritative-resolution helper.
  // Generalized for multi-villager construction (0.1.17): list-based so the
  // handler can fan a single placement out to N builders. Atomic: spend
  // resources once + addBuildingEntity once + setUnitCommand on each id.
  startConstructionWithBuildersDirect: (
    builderIds: readonly number[],
    buildingType: BuildableBuildingType,
    anchor: Position,
  ) => boolean;
  buildingPlaceConfirmValidatorDeps: BuildingPlaceConfirmValidatorDeps;
  // Phase 2D: rallyPoints migrated to world.state.aoe2.* via accessor.
  // No re-check helper needed — rally-point setting has no resource cost
  // or shared-state race; the validator's structural check is sufficient.
  buildingSetRallyPointValidatorDeps: BuildingSetRallyPointValidatorDeps;
  // Phase 1B (building.action): action-specific direct helpers. Each
  // BuildingActionType maps to its own helper; today only 'ungarrison'.
  ungarrisonBuildingDirect: (buildingId: number, release?: GameCommands['building.action']['release']) => boolean;
  ringTownBellDirect: (owner: number) => boolean;
  seekShelter: (owner: number, workerId: number, checkOnly: boolean) => boolean;
  backToWorkDirect: (owner: number) => boolean;
  buildingActionValidatorDeps: BuildingActionValidatorDeps;
  // Phase 1B (trebuchet.pack / trebuchet.unpack): direct helpers wrap the
  // existing beginTrebuchetPack / beginTrebuchetUnpack — both are still
  // called by playerCommandsSystem (deterministic-resolution per §6.4 B1)
  // when a trebuchet's move/attack command triggers a state change.
  // The validator + handler are registered for replay observability and
  // future submitters (Phase 1C+ AI, future HUD button).
  beginTrebuchetPackDirect: (unitId: number) => void;
  trebuchetPackValidatorDeps: TrebuchetPackValidatorDeps;
  beginTrebuchetUnpackDirect: (unitId: number) => void;
  trebuchetUnpackValidatorDeps: TrebuchetUnpackValidatorDeps;
}

/** Register all 16 command type validators + handlers on the given world.
 *  Currently called only by `wireBridgeOps` (live). Phase 3A will add a
 *  `wireReplaySystems` helper that also calls this — replay needs the
 *  same handlers because `SessionReplayer.openAt` re-submits recorded
 *  commands and would throw `ReplayHandlerMissingError` otherwise. */
export function registerCommandHandlers(
  world: GameWorld,
  deps: CommandHandlerDeps,
): void {
  // Phase 1B — unit.move
  world.registerValidator('unit.move', unitMoveValidator);
  // v0.3.114 Delete key.
  world.registerValidator('entity.delete', entityDeleteValidator);
  // v0.3.117 attack-ground.
  world.registerValidator('unit.attackGround', unitAttackGroundValidator);
  // A plain explicit order REPLACES a unit's shift-queued entity chain
  // (v0.3.141, AoE2's rule). Wrapping at the recorded-handler layer keeps the
  // wipe out of the low-level setters the chain's own pops route through.
  const inside = (id: number) => !deps.legacyReplay && deps.accessor.get(garrisonedUnitToBuildingCodec).has(id);
  const wipeThen = <A extends unknown[]>(fn: (unitId: number, ...rest: A) => boolean) =>
    (unitId: number, ...rest: A): boolean => {
      if (inside(unitId)) return false;
      deps.queuedOrders.wipeQueuedEntityOrders(unitId);
      return fn(unitId, ...rest);
    };
  world.registerHandler('unit.attackGround', makeUnitAttackGroundHandler({
    setUnitAttackGroundCommandDirect: wipeThen(deps.setUnitAttackGroundCommandDirect),
  }));
  world.registerHandler('entity.delete', makeEntityDeleteHandler({
    accessor: deps.accessor,
    destroyUnitEntity: deps.destroyUnitEntity,
    destroyBuildingEntity: deps.destroyBuildingEntity,
  }));
  world.registerHandler('unit.move', makeUnitMoveHandler({
    setUnitMoveCommandDirect: wipeThen(deps.setUnitMoveCommandDirect),
    // A ground-only walk keeps its own waypoint list. After an entity
    // order, appending there would silently jump ahead of that job.
    appendMoveWaypointDirect: (id, point) =>
      (!deps.legacyReplay && deps.queuedOrders.appendAfterWork(id, point))
      || deps.appendMoveWaypointDirect(id, point),
  }));
  // Phase 1B — unit.attack
  world.registerValidator('unit.attack', (data, activeWorld) => unitAttackValidator(data, activeWorld, deps.legacyReplay));
  // A bell can reach an idle worker after the simulation has submitted
  // a reaction for it. Check again at execution, including instant entry.
  const takingCover = (id: number) => !deps.legacyReplay && (
    deps.accessor.get(unitCommandsCodec).get(id)?.type === 'garrison'
    || deps.accessor.get(garrisonedUnitToBuildingCodec).has(id)
  );
  const attack = makeUnitAttackHandler({
    setUnitAttackCommandDirect: deps.setUnitAttackCommandDirect,
    wipeQueuedEntityOrders: deps.queuedOrders.wipeQueuedEntityOrders,
  });
  world.registerHandler('unit.attack', (data, activeWorld) => {
    if (data.auto ? !takingCover(data.unitId) : !inside(data.unitId)) attack(data, activeWorld);
  });
  // Phase 1B — unit.gather
  const stoppedThisTick = registerStop(world, deps);
  registerDropOff(world, deps);
  const noShelter = { code: 'no_shelter', message: 'No reachable shelter has room.' };
  const seek = ({ unitId, unitGeneration }: GameCommands['unit.seekShelter'], checkOnly: boolean) => {
    const unit = world.getComponent(unitId, 'unit');
    return unit?.unitType === 'villager' && unit.owner === deps.humanPlayerId
      && world.isCurrent({ id: unitId, generation: unitGeneration })
      && deps.seekShelter(unit.owner, unitId, checkOnly);
  };
  world.registerValidator('unit.seekShelter', data => seek(data, true) || noShelter);
  // Several orders can lose their places together between admission and
  // arrival at the command handler. Report one refusal for that tick.
  let lastFullNotice = -1;
  world.registerHandler('unit.seekShelter', data => {
    if (!seek(data, false) && lastFullNotice !== world.tick) {
      lastFullNotice = world.tick;
      deps.reportRefusal?.(noShelter.message);
    }
  });
  world.registerValidator('unit.gather', unitGatherValidator);
  world.registerHandler('unit.gather', makeUnitGatherHandler({
    setUnitGatherCommandDirect: wipeThen(deps.setUnitGatherCommandDirect),
  }));
  // M6 control — unit.attackMove
  world.registerValidator('unit.attackMove', makeUnitAttackMoveValidator({
    humanPlayerId: deps.humanPlayerId,
  }));
  world.registerHandler('unit.attackMove', makeUnitAttackMoveHandler({
    setUnitAttackMoveCommandDirect: wipeThen(deps.setUnitAttackMoveCommandDirect),
  }));
  // M6 control — unit.patrol
  world.registerValidator('unit.patrol', makeUnitPatrolValidator({
    humanPlayerId: deps.humanPlayerId,
  }));
  world.registerHandler('unit.patrol', makeUnitPatrolHandler({
    setUnitPatrolCommandDirect: wipeThen(deps.setUnitPatrolCommandDirect),
  }));
  // M6 control — unit.stance
  world.registerValidator('unit.stance', makeUnitStanceValidator({
    humanPlayerId: deps.humanPlayerId,
  }));
  world.registerHandler('unit.stance', makeUnitStanceHandler({
    setUnitStance: deps.setUnitStance,
  }));
  // M6 control — unit.formation
  world.registerValidator('unit.formation', makeUnitFormationValidator({
    humanPlayerId: deps.humanPlayerId,
  }));
  world.registerHandler('unit.formation', makeUnitFormationHandler({
    setUnitFormation: deps.setUnitFormation,
  }));
  // A job from a finished building persists like a player order, but
  // follows safe routes. Wait for the validated order to take effect.
  const canAutoGather = makeUnitAutoGatherValidator({ accessor: deps.accessor });
  world.registerValidator('unit.autoGather', canAutoGather);
  world.registerHandler('unit.autoGather', data => {
    const { unitId, resourceId, campBuildingId } = data;
    if (stoppedThisTick(unitId) || (data.shelterOnly && !inside(unitId))) return;
    if (takingCover(unitId)) {
      // A second builder can still hold the completed site for a tick.
      // Pause the job even when the worker entered from the doorway.
      const worker = world.getComponent<GathererComponent>(unitId, 'gatherer');
      const target = world.getEntityRef(resourceId);
      const prior = worker?.shelter?.job;
      if (worker?.shelter && target && (prior?.kind === 'idle'
        || (prior?.kind === 'build' && prior.sites[0]?.id === campBuildingId))) {
        worker.shelter = {
          bell: worker.shelter.bell,
          job: { kind: 'gather', target, delivering: false, automaticGather: true },
        };
      }
      return;
    }
    // A placement can lose its site or its funding after submission.
    // Keep this job unless a new assignment or chain actually took over.
    if (!deps.legacyReplay && (canAutoGather(data, world) !== true
      || deps.queuedOrders.hasQueuedEntityOrders(unitId)
      || deps.accessor.get(unitCommandsCodec).get(unitId)?.queuedBuildRefs?.some(ref =>
        canFinishSite(world, deps.accessor, unitId, ref)))) return;
    if (!deps.setUnitGatherCommandDirect(unitId, resourceId) || deps.legacyReplay) return;
    const unit = world.getComponent<UnitComponent>(unitId, 'unit');
    if (!unit || !isPlayerTaskedVillager(unit.owner, unit.unitType, deps.accessor.get(aiStatesCodec).has(unit.owner))) return;
    const worker = world.getComponent<GathererComponent>(unitId, 'gatherer');
    if (worker) worker.automaticGather = true;
  });
  // Phase 1B — unit.context
  world.registerValidator('unit.context', unitContextValidator);
  world.registerHandler('unit.context', makeUnitContextHandler({
    routeUnitContextCommandDirect: wipeThen(deps.routeUnitContextCommandDirect),
  }));
  // Phase 1B — unit.contextAtEntity
  world.registerValidator('unit.contextAtEntity', unitContextAtEntityValidator);
  const atEntity = makeUnitContextAtEntityHandler({
    routeUnitContextAtEntityCommandDirect: deps.routeUnitContextAtEntityCommandDirect,
    queuedOrders: deps.queuedOrders,
  });
  world.registerHandler('unit.contextAtEntity', (data, activeWorld) => {
    if (data.queue || !inside(data.unitId)) atEntity(data, activeWorld);
  });
  // Phase 1B — sheep.move
  world.registerValidator('sheep.move', sheepMoveValidator);
  world.registerHandler('sheep.move', makeSheepMoveHandler({
    setSheepMoveCommandDirect: deps.setSheepMoveCommandDirect,
  }));
  registerRelicDrop(world, deps);
  // Phase 1B — monk.contextAtEntity
  world.registerValidator('monk.contextAtEntity', monkContextAtEntityValidator);
  const monkAtEntity = makeMonkContextAtEntityHandler({
    routeMonkContextAtEntityCommandDirect: deps.routeMonkContextAtEntityCommandDirect,
  });
  world.registerHandler('monk.contextAtEntity', (data, activeWorld) => {
    if (!inside(data.unitId)) monkAtEntity(data, activeWorld);
  });
  // Phase 1B — queue.train
  world.registerValidator('queue.train', makeQueueTrainValidator(deps.queueTrainValidatorDeps));
  world.registerHandler('queue.train', makeQueueTrainHandler({
    enqueueTrainingDirect: deps.enqueueTrainingDirect,
  }));
  // Phase 1B — queue.research
  world.registerValidator('queue.research', makeQueueResearchValidator(deps.queueResearchValidatorDeps));
  world.registerHandler('queue.research', makeQueueResearchHandler({
    enqueueResearchDirect: deps.enqueueResearchDirect,
  }));
  // Phase 1B — market.action
  world.registerValidator('market.action', makeMarketActionValidator(deps.marketActionValidatorDeps));
  world.registerHandler('market.action', makeMarketActionHandler({
    executeMarketActionDirect: deps.executeMarketActionDirect,
  }));
  // Tribute — the direct executor authoritatively re-checks market ownership,
  // both stockpiles, and the fee at execution time (same-frame-batch safe).
  world.registerValidator('tribute.send', (data) => {
    if (!Number.isInteger(data.playerId) || !Number.isInteger(data.toPlayerId)) {
      return { code: 'invalid_player_id', message: 'Tribute player ids must be integers.' };
    }
    if (data.playerId === data.toPlayerId) {
      return { code: 'self_tribute', message: 'Cannot send tribute to yourself.' };
    }
    if (!Number.isInteger(data.amount) || data.amount <= 0) {
      return {
        code: 'invalid_amount',
        message: `Tribute amount must be a positive whole number; got ${String(data.amount)}.`,
      };
    }
    return true;
  });
  world.registerHandler('tribute.send', (data) => {
    deps.executeTributeDirect(data.playerId, data.toPlayerId, data.resource, data.amount);
  });
  // Phase 1B — building.placeConfirm
  world.registerValidator(
    'building.placeConfirm',
    makeBuildingPlaceConfirmValidator(deps.buildingPlaceConfirmValidatorDeps),
  );
  world.registerHandler('building.placeConfirm', makeBuildingPlaceConfirmHandler({
    startConstructionWithBuildersDirect: deps.startConstructionWithBuildersDirect,
  }));
  // Phase 1B — building.setRallyPoint
  world.registerValidator(
    'building.setRallyPoint',
    makeBuildingSetRallyPointValidator(deps.buildingSetRallyPointValidatorDeps),
  );
  world.registerHandler('building.setRallyPoint', makeBuildingSetRallyPointHandler({
    accessor: deps.accessor,
  }));
  // Phase 1B — building.action
  world.registerValidator(
    'building.action',
    makeBuildingActionValidator(deps.buildingActionValidatorDeps),
  );
  world.registerHandler('building.action', makeBuildingActionHandler({
    ringTownBellDirect: deps.ringTownBellDirect,
    backToWorkDirect: deps.backToWorkDirect,
    removeGatherPoint: id => deps.accessor.mutate(rallyPointsCodec, points => points.delete(id)),
    ungarrisonBuildingDirect: deps.ungarrisonBuildingDirect,
  }));
  // Phase 1B — trebuchet.pack
  world.registerValidator(
    'trebuchet.pack',
    makeTrebuchetPackValidator(deps.trebuchetPackValidatorDeps),
  );
  world.registerHandler('trebuchet.pack', makeTrebuchetPackHandler({
    beginTrebuchetPackDirect: deps.beginTrebuchetPackDirect,
  }));
  // Phase 1B — trebuchet.unpack
  world.registerValidator(
    'trebuchet.unpack',
    makeTrebuchetUnpackValidator(deps.trebuchetUnpackValidatorDeps),
  );
  world.registerHandler('trebuchet.unpack', makeTrebuchetUnpackHandler({
    beginTrebuchetUnpackDirect: deps.beginTrebuchetUnpackDirect,
  }));
  // All 15 Phase 1B commands now wired.
}
