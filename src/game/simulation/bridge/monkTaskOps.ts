// Slice 5 Monk subsystem. Heal / convert / pickup / deposit task lifecycle,
// plus the AI-side auto-assignment and human-side context-click routing.
// Factored out of `createSimulationBridge.ts` so the bridge file only keeps
// the plumbing. The factory closes over its collaborator functions; persisted
// task and combat maps live in world.state through BridgeStateAccessor, while
// bridgeState owns runtime caches. Load and destroy hooks use those same owners.
//
// See sharedTypes.ts for MonkTask and bridgeConstants.ts for MONK_*/AI_MONK_*
// constants; the factory accepts both as deps rather
// than importing the constants so tests could tweak them if needed later.
//
// Design note on dep-bag size: this subsystem has more dependencies than the
// other bridge extractions because convert / deposit / pickup mutate across
// population, unitCommands, visibility sources, and multiple Monk-specific
// side maps. The deps object stays flat for parity with the other bridge
// factories; the shape is named (`MonkTaskDeps`) so readers can navigate it
// in one jump.

import { endPatrol } from './patrolCommandOps';
import { admitHumanCommand } from './humanCommandBoundary';
import { canCarryRelics, isMonasticUnit } from '../monasticUnits';
import type { EntityRef, Position } from 'civ-engine';

import type {
  BuildingComponent,
  ResourceComponent,
  UnitComponent,
  UnitTransformComponent,
  UnitType,
} from '../types';
import type { MonkTask } from './sharedTypes';
import type { GameWorld } from './pureHelpers';
import { createMonkAiSearchHelpers } from './monkAiSearchHelpers';
import { monkTaskAllowed } from './monkActionRange';
import { createMonkTaskAppliers } from './monkTaskAppliers';
import {
  combatStatesCodec,
  monkCarriedRelicCodec,
  monkTasksCodec,
  playerTeamsCodec,
  unitCommandsCodec,
} from './bridgeStateSerialize';
import { isEnemyOwner } from '../alliances';
import { readSightOwners } from './humanSight';
import { hasPendingUnitCommand } from './pendingCommandQuery';
import { relicHolder } from './relicGround';
import { TRAFFIC_STARVATION_TICKS, trafficProgressClock } from './movementTrafficElection';

export interface MonkTaskDeps {
  legacyReplay: boolean;
  world: GameWorld;
  state: import('./bridgeState').BridgeState;
  // Phase 2D — accessor for migrated slots, including monkTasks.
  accessor: import('./bridgeStateAccessor').BridgeStateAccessor;
  // Collaborators. Thin wrappers around bridge-local helpers; the factory
  // just calls them — the implementations still live in createWorld because
  // they touch other side maps this subsystem intentionally does not own.
  clearUnitCommand: (unitId: number) => void;
  clearGathererOrder: (unitId: number) => void;
  markOutOfBandRenderChange: () => void;
  getEntityRef: (id: number) => EntityRef | null;
  destroyResourceEntity: (id: number) => void;
  destroyUnitEntity: (id: number) => void; // Heresy: destroy a converted unit instead of flipping it.
  buildingOccupiesCell: (
    buildingId: number,
    x: number,
    y: number,
    activeWorld?: GameWorld,
  ) => boolean;
  isAiMilitaryUnit: (unitType: UnitType) => boolean;
  isVisibleToOwner: (owner: number, x: number, y: number) => boolean;
  /** The VisibilityMap's explored record: what the computer knows of relics. */
  isExploredByOwner: (owner: number, x: number, y: number) => boolean;
  /** transformOps' occupancy sync, for the relic a Monk picks up (work 128). */
  syncOccupancyForEntity: (entity: number) => void;
  currentEntityId: (
    activeWorld: GameWorld,
    ref: EntityRef | undefined | null,
  ) => number | null;
  unitTint: (unitType: UnitType, owner: number) => number;
  /** worldOccupancy.notePassabilityChange, announced at every conversion
   *  flip: ownership is an input of gate admittance (see monkTaskAppliers). */
  notePassabilityChange: () => void;
  // Constants passed through as deps so tests could tweak them without
  // rewiring the module-level imports here.
  aiMonkHealHpFraction: number;
  monkHealTickInterval: number;
  monkHealHpPerInterval: number;
  monkConvertProgressPerTick: number;
  monkConvertFlipThreshold: number;
}

export interface MonkTaskOps {
  // AI-side per-decision-tick monk task routing: walks every owned Monk and
  // pushes a `monk.contextAtEntity` intention so the command handler applies the
  // highest-priority idle task (deposit > pickup > heal) at the start of the
  // next tick. (Full-review L4: the legacy direct-mutation `assignAiMonkTasks`
  // entry point was removed — this intention path is the ONLY AI monk-task
  // route, keeping the direct-mutation-vs-intention race of KAD-0008 closed.)
  pushAiMonkTaskIntentions(
    owner: number,
    pushMonkContextAtEntityIntention: (
      monkId: number,
      targetEntityId: number,
      options: { expectedOwner: number; intendedTaskKind: MonkTask['kind'] },
    ) => void,
    /** Whether this Monk can walk to within its action range of the cell:
     *  the planner's own answer, so no Monk is sent for a relic it cannot reach. */
    canReachWithinMonkRange: (unitId: number, target: Position) => boolean,
    canReachMonastery: (unitId: number, buildingId: number) => boolean,
  ): void;
  // Search helpers used by the AI monk task routing and save/load tests.
  findNearestOwnedMonasteryToDeposit(owner: number, origin: Position, canDeposit?: (buildingId: number) => boolean): number | null;
  findNearestKnownNeutralRelic(
    owner: number,
    origin: Position,
    canFetch?: (position: Position) => boolean,
  ): number | null;
  findNearestWoundedFriendlyMilitary(owner: number, origin: Position): number | null;
  // Task-apply handlers invoked by `prototypeMonkBehavior` once the Monk is
  // within action range of its target.
  applyMonkHeal(monkId: number, targetId: number, monkUnit: UnitComponent): void;
  applyMonkConvert(
    monkId: number,
    targetId: number,
    monkUnit: UnitComponent,
    activeWorld: GameWorld,
  ): void;
  applyMonkPickup(monkId: number, relicId: number): void;
  applyMonkDeposit(
    monkId: number,
    monasteryId: number,
    monkUnit: UnitComponent,
    activeWorld: GameWorld,
  ): void;
  // Task bookkeeping primitives. Used by apply* and by the context-click
  // routing helpers.
  setMonkTask(monkId: number, kind: MonkTask['kind'], targetEntityRef: EntityRef): boolean;
  clearMonkTask(monkId: number): void;
  // Human-side click routing.
  findMonkContextTargetAtCell(x: number, y: number, monkOwner: number): number | null;
  // Admit a human `monk.contextAtEntity` order (DESIGN v17 §6.4).
  // The validator runs on admission and again before the tick. The handler runs at
  // start of NEXT step's `processCommands` and delegates to
  // `routeMonkContextAtEntityCommandDirect` (in unitCommandOps).
  issueMonkContextCommandAtEntity(monkId: number, targetEntityId: number): boolean;
}

export function createMonkTaskOps(deps: MonkTaskDeps): MonkTaskOps {
  const {
    world,
    state,
    accessor,
    clearUnitCommand,
    clearGathererOrder,
    markOutOfBandRenderChange,
    destroyResourceEntity,
    destroyUnitEntity,
    buildingOccupiesCell,
    isAiMilitaryUnit,
    isVisibleToOwner,
    isExploredByOwner,
    syncOccupancyForEntity,
    currentEntityId,
    unitTint,
    notePassabilityChange,
    aiMonkHealHpFraction,
    monkHealTickInterval,
    monkHealHpPerInterval,
    monkConvertProgressPerTick,
    monkConvertFlipThreshold,
  } = deps;
  type AiMonkTaskCandidate = {
    monkId: number;
    kind: MonkTask['kind'];
    targetEntityId: number;
  };

  // Derive claims from live orders on each decision. If a collector dies
  // or its route fails, its target is immediately available again. A Monk
  // stuck behind traffic for a full starvation interval can use help.
  function relicsBeingFetched(owner: number): Set<number> {
    const claimed = new Set<number>();
    for (const [id, task] of accessor.get(monkTasksCodec)) {
      if (task.kind !== 'pickup') continue;
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (unit?.owner !== owner || !canCarryRelics(unit.unitType)) continue;
      const position = world.getComponent<Position>(id, 'position');
      const relic = currentEntityId(world, task.targetEntityRef);
      if (!position || relic === null) continue;
      const transform = world.getComponent<UnitTransformComponent>(id, 'unitTransform');
      const since = transform && trafficProgressClock(transform, position, world.tick);
      if (since === undefined || world.tick - since <= TRAFFIC_STARVATION_TICKS) claimed.add(relic);
    }
    return claimed;
  }

  function visitAiMonkTaskCandidates(
    owner: number,
    accept: (candidate: AiMonkTaskCandidate) => void,
    canReachWithinMonkRange: (unitId: number, target: Position) => boolean,
    canReachMonastery: (unitId: number, buildingId: number) => boolean,
  ): void {
    const claimed = deps.legacyReplay ? undefined : relicsBeingFetched(owner);
    for (const monkId of world.query('unit')) {
      const unit = world.getComponent<UnitComponent>(monkId, 'unit');
      if (!unit || unit.owner !== owner || !isMonasticUnit(unit.unitType)) {
        continue;
      }
      // An escape can still be queued, or can outlast the next decision
      // and the sighting itself. Let the collector finish its walk.
      if (!deps.legacyReplay && (accessor.get(unitCommandsCodec).has(monkId)
        || hasPendingUnitCommand(state.pendingCommands, monkId))) continue;
      // Skip Monks already on a task — let the existing one finish so
      // we don't thrash mid-walk.
      if (accessor.get(monkTasksCodec).has(monkId)) {
        continue;
      }
      const monkPosition = world.getComponent<Position>(monkId, 'position');
      if (!monkPosition) {
        continue;
      }

      // Priority 1: deposit a carried relic.
      if (accessor.get(monkCarriedRelicCodec).has(monkId)) {
        // eslint-disable-next-line @typescript-eslint/no-use-before-define -- pre-existing; see defect register 2026-08-31
        const monasteryId = findNearestOwnedMonasteryToDeposit(owner, monkPosition, (buildingId) => (
          canReachMonastery(monkId, buildingId)
        ));
        if (monasteryId !== null) {
          accept({ monkId, kind: 'deposit', targetEntityId: monasteryId });
        }
        continue;
      }

      // Priority 2: fetch the nearest neutral relic the seat knows of, on
      // ground it has explored (monkAiSearchHelpers says why), that this Monk
      // can walk to within reach of. A relic it cannot reach is passed over,
      // not chosen and dropped every decision: one in a lake took the Monks
      // off healing and every other relic for the rest of the match (work 128,
      // review round 0). Current DE permits Monks and Missionaries to carry
      // relics (update 169123), so either may fetch one before healing.
      if (canCarryRelics(unit.unitType)) {
        // eslint-disable-next-line @typescript-eslint/no-use-before-define -- pre-existing; see defect register 2026-08-31
        const relicId = findNearestKnownNeutralRelic(owner, monkPosition, (relicPosition) => (
          canReachWithinMonkRange(monkId, relicPosition)
        ), claimed);
        if (relicId !== null) {
          claimed?.add(relicId);
          accept({ monkId, kind: 'pickup', targetEntityId: relicId });
          continue;
        }
      }

      // Priority 3: heal the nearest wounded friendly military unit.
      // eslint-disable-next-line @typescript-eslint/no-use-before-define -- pre-existing; see defect register 2026-08-31
      const woundedId = findNearestWoundedFriendlyMilitary(owner, monkPosition);
      if (woundedId !== null) {
        accept({ monkId, kind: 'heal', targetEntityId: woundedId });
      }
    }
  }

  function pushAiMonkTaskIntentions(
    owner: number,
    pushMonkContextAtEntityIntention: (
      monkId: number,
      targetEntityId: number,
      options: { expectedOwner: number; intendedTaskKind: MonkTask['kind'] },
    ) => void,
    canReachWithinMonkRange: (unitId: number, target: Position) => boolean,
    canReachMonastery: (unitId: number, buildingId: number) => boolean,
  ): void {
    visitAiMonkTaskCandidates(owner, ({ monkId, kind, targetEntityId }) => {
      pushMonkContextAtEntityIntention(monkId, targetEntityId, {
        expectedOwner: owner,
        intendedTaskKind: kind,
      });
    }, canReachWithinMonkRange, canReachMonastery);
  }

  // FU4 AI helper. Returns the nearest owned, completed Monastery to a
  // Monk that needs to deposit a carried relic, accepting only targets its
  // building-approach planner can reach. An unreachable nearest Monastery
  // must not prevent a carrier returning to another one. With none reachable
  // the Monk waits with its relic until the route or the buildings change.
  const aiSearch = createMonkAiSearchHelpers({
    world,
    accessor,
    isAiMilitaryUnit,
    isExploredByOwner,
    aiMonkHealHpFraction,
  });
  const {
    findNearestOwnedMonasteryToDeposit,
    findNearestKnownNeutralRelic,
    findNearestWoundedFriendlyMilitary,
  } = aiSearch;

  const appliers = createMonkTaskAppliers({
    world, legacyReplay: deps.legacyReplay,
    state,
    accessor,
    clearUnitCommand,
    clearGathererOrder,
    markOutOfBandRenderChange,
    destroyResourceEntity,
    destroyUnitEntity,
    isVisibleToOwner,
    currentEntityId,
    unitTint,
    clearMonkTask,
    notePassabilityChange,
    syncOccupancyForEntity,
    monkHealTickInterval,
    monkHealHpPerInterval,
    monkConvertProgressPerTick,
    monkConvertFlipThreshold,
  });
  const { applyMonkHeal, applyMonkConvert, applyMonkPickup, applyMonkDeposit } = appliers;

  function setMonkTask(
    monkId: number,
    kind: MonkTask['kind'],
    targetEntityRef: EntityRef,
  ): boolean {
    const task = { kind, targetEntityRef };
    if (!deps.legacyReplay && !monkTaskAllowed(accessor, monkId, task)) return false;
    // Clear any lingering combat/move command on the Monk; the behaviour
    // system will drive movement for the duration of the task.
    if (!deps.legacyReplay) endPatrol(accessor, monkId);
    clearUnitCommand(monkId);
    accessor.mutate(monkTasksCodec, (m) => m.set(monkId, task));
    return true;
  }

  function clearMonkTask(monkId: number): void {
    const monkTasks = accessor.get(monkTasksCodec);
    if (monkTasks.delete(monkId)) {
      accessor.markDirty(monkTasksCodec);
    }
  }

  // Context-click target selection for a Monk. A Monk clicking a cell
  // prefers: friendly wounded unit (heal) > enemy unit (convert) > friendly
  // Monastery (deposit, if carrying a relic) > neutral relic (pickup).
  // Buildings other than a friendly Monastery are intentionally skipped —
  // otherwise the Monk would consume the click and short-circuit the
  // convert pass, leaving the Monk with a useless move-fallback (Codex P2
  // review). Enemy targets are rejected if no owner in the Monk's owner's
  // sight (itself and its allies) sees them — the player shouldn't be able
  // to convert fog-hidden enemies. Friendly and owned targets skip the visibility guard (they're
  // the player's own units and always "visible" to them), and relic /
  // Monastery lookups likewise reference owned or world entities that fog
  // memory already surfaces.
  function findMonkContextTargetAtCell(
    x: number,
    y: number,
    monkOwner: number,
  ): number | null {
    // Pass 1: friendly wounded unit at this cell (heal priority). A
    // healthy friendly is skipped so an overlapping enemy can still be
    // picked up by pass 2.
    for (const id of world.query('position', 'unit')) {
      const position = world.getComponent<Position>(id, 'position');
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (!position || !unit || position.x !== x || position.y !== y) {
        continue;
      }
      if (unit.owner !== monkOwner) {
        continue;
      }
      const combat = accessor.get(combatStatesCodec).get(id);
      if (!combat || combat.currentHp >= combat.maxHp) {
        continue;
      }
      return id;
    }

    // Pass 2: ENEMY unit at this cell (convert) — only if the Monk's owner
    // sees the cell, through its own eyes or an ally's (humanSight.ts; register
    // 2026-09-24). An ally's unit is not a conversion target, so the click
    // falls through to a walk, as it does on the by-entity route.
    const sight = readSightOwners(accessor, monkOwner);
    for (const id of world.query('position', 'unit')) {
      const position = world.getComponent<Position>(id, 'position');
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (!position || !unit || position.x !== x || position.y !== y) {
        continue;
      }
      if (!isEnemyOwner(accessor.get(playerTeamsCodec), monkOwner, unit.owner)) {
        continue;
      }
      if (!sight.some((owner) => isVisibleToOwner(owner, x, y))) {
        continue;
      }
      return id;
    }

    // Building: only interesting if it's a friendly Monastery (deposit).
    for (const id of world.query('position', 'building')) {
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (!building || building.owner !== monkOwner || building.buildingType !== 'monastery') {
        continue;
      }
      if (buildingOccupiesCell(id, x, y)) {
        return id;
      }
    }

    // Resource: relic.
    for (const id of world.query('position', 'resource')) {
      const position = world.getComponent<Position>(id, 'position');
      const resource = world.getComponent<ResourceComponent>(id, 'resource');
      if (!position || !resource || position.x !== x || position.y !== y) {
        continue;
      }
      // A relic in a Monk's hands is not on the ground (relicGround.ts).
      if (resource.resourceType === 'relic' && relicHolder(accessor, id) === null) {
        return id;
      }
    }

    return null;
  }

  // The live command drain submits the admitted `monk.contextAtEntity`.
  // The pre-1B body lives as `routeMonkContextAtEntityCommandDirect` in
  // unitCommandOps.ts; the handler delegates to it at start of next step.
  function issueMonkContextCommandAtEntity(
    monkId: number,
    targetEntityId: number,
  ): boolean {
    const result = admitHumanCommand(world, 'monk.contextAtEntity', {
      unitId: monkId,
      targetEntityId,
    });
    return result.accepted;
  }

  return {
    pushAiMonkTaskIntentions,
    findNearestOwnedMonasteryToDeposit,
    findNearestKnownNeutralRelic,
    findNearestWoundedFriendlyMilitary,
    applyMonkHeal,
    applyMonkConvert,
    applyMonkPickup,
    applyMonkDeposit,
    setMonkTask,
    clearMonkTask,
    findMonkContextTargetAtCell,
    issueMonkContextCommandAtEntity,
  };
}
