// Local traffic arbitration for narrow passages. Global A* deliberately sees
// only durable topology (terrain, resources, and buildings); this layer keeps
// active friendly movers from using subcell slots to pass each other in
// a one-cell choke. Every input an election reads — positions, headings and
// each member's starvation clock — comes from a tick-start snapshot, so all
// members of one jam elect the same winner whatever order the systems consult
// the arbiter in. Iteration order is STABLE across live play, save/load and
// replay (dense id-indexed stores, sorted query caches, systems by phase then
// registration); the snapshot is what makes the decision independent of it.

import type { Position } from 'civ-engine';

import type { GathererComponent, UnitComponent, UnitTransformComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec, gathererDropOffStuckSinceTickCodec, monkTasksCodec, unitCommandsCodec } from './bridgeStateSerialize';
import { UNIT_SUBGRID_RESOLUTION, type GameWorld } from './pureHelpers';
import { waitingForDropOffRetry } from './villagerDropOffAssignment';
import { isPlayerTaskedVillager, playerFishing } from './gatherCarryOn';
import { stationaryMonk, stationaryOrder } from './movementTrafficTarget';
import { closedTrafficGroup } from './movementTrafficClosure';
import { TRAFFIC_STARVATION_TICKS, electTrafficWinnerDetailed, trafficProgressClock } from './movementTrafficElection';

export type MovementLaneAxis = 'horizontal' | 'vertical';

interface QueuePosition {
  readonly cell: Position;
  readonly axis: MovementLaneAxis;
  readonly offset: Position;
}

export type MovementLane = MovementLaneAxis | QueuePosition;

export type MovementTrafficDecision =
  | { readonly kind: 'wait'; readonly lineUp?: QueuePosition }
  | {
    readonly kind: 'proceed';
    readonly laneAxis?: MovementLaneAxis;
    readonly preparedTransform?: UnitTransformComponent;
  };

interface TrafficUnitSnapshot {
  readonly id: number;
  readonly owner: number;
  readonly position: Position;
  readonly fineX: number;
  readonly fineY: number;
  readonly activeIntent: boolean;
  readonly direction: Position | null;
  readonly recentAttempt: boolean;
  /** The starvation clock the election reads for this unit — see
   *  `trafficProgressClock`. Snapshotted with everything else. */
  readonly progressTick: number | undefined;
}

/** One admission through the starvation rule rather than lowest-id. */
export interface TrafficReliefEvent {
  readonly unitId: number;
  readonly tick: number;
  readonly waited: number;
}

interface TrafficIntent {
  readonly key: string;
  readonly target: Position | null;
}

interface MovementTrafficOpsDeps {
  readonly world: GameWorld;
  readonly legacyReplay?: boolean;
  readonly accessor: BridgeStateAccessor;
  readonly isCellPassableForUnit: (
    unitId: number,
    x: number,
    y: number,
    activeWorld: GameWorld,
  ) => boolean;
  /** Fired for every admission the starvation rule grants. Production wires
   *  nothing here; the boot-map relief gate injects a counter through it. */
  /** The bridge commits an admitted mover's bookkeeping with its step.
   * Standalone callers and waiting movers still publish it here. */
  readonly deferTransformToStep?: boolean;
  readonly onStarvationRelief?: (event: TrafficReliefEvent) => void;
}

function cardinalDirection(from: Position, to: Position): Position | null {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  return { x: dx, y: dy };
}

function dominantDirection(from: Position, to: Position): Position | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  return Math.abs(dx) >= Math.abs(dy)
    ? { x: Math.sign(dx), y: 0 }
    : { x: 0, y: Math.sign(dy) };
}

function laneKey(owner: number, cell: Position): string {
  return `${owner}:${cell.x},${cell.y}`;
}

function projection(unit: TrafficUnitSnapshot, direction: Position): number {
  return unit.fineX * direction.x + unit.fineY * direction.y;
}

// The last whole substep before the next tile. The other axis is centred.
function laneOffset(sign: number): number {
  if (sign === 0) return 0.5;
  return sign > 0 ? 1 - 1 / UNIT_SUBGRID_RESOLUTION : 0;
}

export function createMovementTrafficOps(deps: MovementTrafficOpsDeps): {
  resolveMovementTraffic(
    unitId: number,
    nextStep: Position,
    activeWorld?: GameWorld,
  ): MovementTrafficDecision;
} {
  const { world, accessor, isCellPassableForUnit, onStarvationRelief } = deps;
  let snapshotTick: number | null = null;
  const lanes = new Map<string, TrafficUnitSnapshot[]>();
  const snapshotById = new Map<number, TrafficUnitSnapshot>();
  const attemptedDirections = new Map<number, Position>();
  const originReservations = new Map<string, number>();
  const destinationReservations = new Map<string, number>();
  const waitingAt = new Map<string, number[]>();

  function trafficIntentFor(
    id: number,
    activeWorld: GameWorld,
  ): TrafficIntent | null {
    const command = accessor.get(unitCommandsCodec).get(id);
    if (command) {
      const targetRef = command.targetEntityRef ?? command.buildingRef;
      // An order can last for minutes without another step. A worker
      // or attacker in range uses a slot and leaves this lane open.
      if (!deps.legacyReplay && stationaryOrder(activeWorld, accessor, id, command)) return null;
      return {
        key: [
          'command',
          command.type,
          command.target.x,
          command.target.y,
          targetRef?.id ?? '-',
          targetRef?.generation ?? '-',
        ].join(':'),
        target: command.target,
      };
    }
    const monkTask = accessor.get(monkTasksCodec).get(id);
    if (monkTask) {
      if (!deps.legacyReplay && stationaryMonk(activeWorld, accessor, id, monkTask)) return null;
      return {
        key: [
          'monk',
          monkTask.kind,
          monkTask.targetEntityRef.id,
          monkTask.targetEntityRef.generation,
        ].join(':'),
        target: activeWorld.getComponent<Position>(monkTask.targetEntityRef.id, 'position') ?? null,
      };
    }
    const gatherer = activeWorld.getComponent<GathererComponent>(id, 'gatherer');
    if (!gatherer) return null;
    if (gatherer.task === 'to-resource' && gatherer.targetResourceId !== null) {
      return {
        key: `gather:resource:${gatherer.targetResourceId}`,
        target: activeWorld.getComponent<Position>(gatherer.targetResourceId, 'position') ?? null,
      };
    }
    if (gatherer.task === 'to-dropoff') {
      // A load with no usable route stays in hand between path checks.
      // Count the carrier on the retry tick, before another worker can
      // claim the same crossing in the opposite direction.
      const stuckSince = accessor.get(gathererDropOffStuckSinceTickCodec).get(id);
      if (!deps.legacyReplay && waitingForDropOffRetry(stuckSince, activeWorld.tick)) return null;
      if (gatherer.dropOffBuildingId === null) {
        return deps.legacyReplay || stuckSince === undefined ? null : { key: 'gather:dropoff:pending', target: null };
      }
      return {
        key: `gather:dropoff:${gatherer.dropOffBuildingId}`,
        target: activeWorld.getComponent<Position>(gatherer.dropOffBuildingId, 'position') ?? null,
      };
    }
    if (gatherer.task === 'idle' && gatherer.hasExplicitGatherOrder) {
      return { key: `gather:pending:${gatherer.desiredResource}`, target: null };
    }
    return null;
  }

  function snapshotForTick(
    activeWorld: GameWorld,
    firstId: number,
    firstTransform: UnitTransformComponent | undefined,
  ): void {
    if (snapshotTick === activeWorld.tick) return;
    const snapshot: TrafficUnitSnapshot[] = [];
    lanes.clear();
    snapshotById.clear();
    attemptedDirections.clear();
    originReservations.clear();
    destinationReservations.clear();
    waitingAt.clear();
    for (const id of activeWorld.query('position', 'unit', 'unitTransform')) {
      const position = activeWorld.getComponent<Position>(id, 'position');
      const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
      const transform = id === firstId
        ? firstTransform
        : activeWorld.getComponent<UnitTransformComponent>(id, 'unitTransform');
      if (!position || !unit || !transform) continue;
      const intent = trafficIntentFor(id, activeWorld);
      const attemptAge = transform.trafficAttemptTick === undefined
        ? Number.POSITIVE_INFINITY
        : activeWorld.tick - transform.trafficAttemptTick;
      const rememberedIsCurrent = intent !== null
        && transform.trafficIntentKey === intent.key
        && attemptAge >= 0
        && attemptAge <= 1;
      const rememberedDirection = cardinalDirection(
        { x: 0, y: 0 },
        {
          x: transform.trafficDirectionX ?? 0,
          y: transform.trafficDirectionY ?? 0,
        },
      );
      snapshot.push({
        id,
        owner: unit.owner,
        position: { ...position },
        fineX: transform.fineX,
        fineY: transform.fineY,
        activeIntent: intent !== null,
        direction: rememberedIsCurrent
          ? rememberedDirection
          : intent?.target
            ? dominantDirection(position, intent.target)
            : null,
        recentAttempt: rememberedIsCurrent && rememberedDirection !== null,
        progressTick: trafficProgressClock(transform, position, activeWorld.tick),
      });
    }
    snapshot.sort((left, right) => left.id - right.id);
    for (const unit of snapshot) {
      snapshotById.set(unit.id, unit);
      // Snapshot every entrance before any voter moves, including
      // workers in lines that the cycle itself cannot see.
      if (deps.legacyReplay || !unit.recentAttempt || !unit.direction || unit.progressTick === undefined
        || activeWorld.tick - unit.progressTick <= TRAFFIC_STARVATION_TICKS) continue;
      const key = laneKey(unit.owner, {
        x: unit.position.x + unit.direction.x, y: unit.position.y + unit.direction.y,
      });
      const line = waitingAt.get(key);
      if (line) line.push(unit.id);
      else waitingAt.set(key, [unit.id]);
    }
    snapshotTick = activeWorld.tick;
  }

  // A town can have hundreds of movers, but only occupants of a queried
  // cell can affect a turn. Build the index once on the first narrow lane
  // each tick. Index positions, not activity. Even a unit idle at snapshot
  // time can join the queue later, including from open ground.
  function indexLanes(): void {
    if (lanes.size > 0) return;
    for (const unit of snapshotById.values()) {
      const key = laneKey(unit.owner, unit.position);
      const cell = lanes.get(key);
      if (cell) cell.push(unit);
      else lanes.set(key, [unit]);
    }
  }

  function participating(unit: TrafficUnitSnapshot): boolean {
    return unit.activeIntent || attemptedDirections.has(unit.id);
  }

  function narrowLaneAxis(
    unitId: number,
    current: Position,
    nextStep: Position,
    activeWorld: GameWorld,
  ): MovementLaneAxis | null {
    const direction = cardinalDirection(current, nextStep);
    if (!direction) return null;
    const hasBlockedFlanks = (cell: Position): boolean => {
      const flanks = direction.x !== 0
        ? [{ x: cell.x, y: cell.y - 1 }, { x: cell.x, y: cell.y + 1 }]
        : [{ x: cell.x - 1, y: cell.y }, { x: cell.x + 1, y: cell.y }];
      return flanks.every((flank) => (
        !isCellPassableForUnit(unitId, flank.x, flank.y, activeWorld)
      ));
    };
    // Checking both cells preserves a one-wide lane through a bend: the corner
    // itself has an open flank (the outgoing leg), while the incoming or
    // outgoing neighbour remains statically one cell wide.
    const isNarrow = hasBlockedFlanks(current) || hasBlockedFlanks(nextStep);
    if (!isNarrow) return null;
    return direction.x !== 0 ? 'horizontal' : 'vertical';
  }

  /**
   * Keeps the unit's starvation clock — the record `trafficProgressClock`
   * reads — so the election can find a unit that is waiting and not moving.
   *
   * The clock restarts on a cell change (progress) and when the unit resumes
   * asking after a gap (it was standing still by choice), and is seeded the
   * first time a unit is arbitrated so it starts from a known tick rather
   * than reading as infinitely old. Recording ADMISSIONS instead detected
   * nothing, and the reason is worth keeping straight: the arbiter is
   * consulted about once per unit per tick (~44 consults per tick across the
   * ~44 units then moving — an earlier note mislabelled that total as
   * per-unit), an admitted tick credits 0.32 fine units and a cell is 4, so a
   * villager frozen for 2,750 ticks that still collected sporadic admissions
   * (12 in 40 ticks — under one cell of movement) reset an admission clock
   * every time. Crossing a cell needs ~12.5 CONSECUTIVE admissions; only a
   * cell change proves the unit is getting somewhere.
   */
  function resolveMovementTraffic(
    unitId: number,
    nextStep: Position,
    activeWorld: GameWorld = world,
  ): MovementTrafficDecision {
    const transform = activeWorld.getComponent<UnitTransformComponent>(unitId, 'unitTransform');
    const position = activeWorld.getComponent<Position>(unitId, 'position');
    let prepared = transform;
    if (transform && position) {
      const clock = trafficProgressClock(transform, position, activeWorld.tick) ?? activeWorld.tick;
      if (
        clock !== transform.trafficProgressTick
        || transform.trafficProgressCellX !== position.x
        || transform.trafficProgressCellY !== position.y
      ) {
        prepared = {
          ...transform,
          trafficProgressTick: clock,
          trafficProgressCellX: position.x,
          trafficProgressCellY: position.y,
        };
      }
    }

    // The first caller's clock belongs to this snapshot. Its direction
    // belongs to the attempt, after the snapshot, even on a wait.
    snapshotForTick(activeWorld, unitId, prepared);
    const mover = snapshotById.get(unitId);
    const direction = mover && cardinalDirection(mover.position, nextStep);
    if (direction) {
      attemptedDirections.set(unitId, direction);
      const intent = trafficIntentFor(unitId, activeWorld);
      if (prepared && intent && (
        prepared.trafficDirectionX !== direction.x
        || prepared.trafficDirectionY !== direction.y
        || prepared.trafficIntentKey !== intent.key
        || prepared.trafficAttemptTick !== activeWorld.tick
      )) {
        prepared = {
          ...prepared,
          trafficDirectionX: direction.x,
          trafficDirectionY: direction.y,
          trafficIntentKey: intent.key,
          trafficAttemptTick: activeWorld.tick,
        };
      }
    }
    const decision: MovementTrafficDecision = mover && direction
      ? arbitrate(mover, direction, nextStep, activeWorld)
      : { kind: 'proceed' };
    if (prepared && prepared !== transform) {
      if (deps.deferTransformToStep && decision.kind === 'proceed') {
        return { ...decision, preparedTransform: prepared };
      }
      activeWorld.setComponent(unitId, 'unitTransform', prepared);
    }
    return decision;
  }

  function arbitrate(
    mover: TrafficUnitSnapshot,
    direction: Position,
    nextStep: Position,
    activeWorld: GameWorld,
  ): MovementTrafficDecision {
    const unitId = mover.id;
    const laneAxis = narrowLaneAxis(unitId, mover.position, nextStep, activeWorld);
    if (!laneAxis) return { kind: 'proceed' };

    indexLanes();
    const directionFor = (unit: TrafficUnitSnapshot): Position | null => (
      attemptedDirections.get(unit.id) ?? unit.direction
    );
    const originKey = laneKey(mover.owner, mover.position);
    const existingReservation = originReservations.get(originKey);
    if (existingReservation !== undefined && existingReservation !== mover.id) {
      return { kind: 'wait' };
    }
    const destinationKey = laneKey(mover.owner, nextStep);
    // A late starter cannot reverse a crossing already granted this tick.
    const entrant = destinationReservations.get(originKey);
    if (!mover.activeIntent && entrant !== undefined && originReservations.get(destinationKey) === entrant) return { kind: 'wait' };
    const incoming = destinationReservations.get(destinationKey);
    if (incoming !== undefined && incoming !== mover.id) return { kind: 'wait' };
    if (lanes.get(destinationKey)?.some(participating)) {
      const nextFor = (unit: TrafficUnitSnapshot): Position | null => {
        if (
          unit.id !== mover.id
          && !attemptedDirections.has(unit.id)
          && !unit.recentAttempt
        ) {
          return null;
        }
        const unitDirection = unit.id === mover.id ? direction : directionFor(unit);
        return unitDirection
          ? { x: unit.position.x + unitDirection.x, y: unit.position.y + unitDirection.y }
          : null;
      };
      const cycle = closedTrafficGroup(
        mover, nextFor, cell => lanes.get(laneKey(mover.owner, cell)), participating,
        waitingAt.size ? cell => waitingAt.get(laneKey(mover.owner, cell)) : undefined,
        deps.legacyReplay === true,
      );
      // A closed loop and any starved workers at its entrances
      // share one election. Ordinary followers keep waiting.
      // Clocks come from the snapshot like every other input. A member's own
      // consult re-stamps its record mid-tick, and reading that live made the
      // members that asked before it elect a different winner (review E2).
      const lastProgressTick = (id: number): number | undefined => snapshotById.get(id)?.progressTick;
      const election = cycle
        ? electTrafficWinnerDetailed(cycle, activeWorld.tick, lastProgressTick)
        : null;
      if (!election || mover.id !== election.winner) {
        // Close up at walking speed on the same leg without taking
        // the crossing or resetting the original wait clock.
        const d = mover.direction;
        if (!deps.legacyReplay && mover.recentAttempt && d?.x === direction.x && d.y === direction.y) {
          const offset = { x: laneOffset(d.x), y: laneOffset(d.y) };
          const limit = ((mover.position.x + offset.x) * d.x + (mover.position.y + offset.y) * d.y)
            * UNIT_SUBGRID_RESOLUTION;
          // Player workers can still be off centre at the edge. Use
          // their waiting time to line up and hold the normal bounded
          // movement credit. Keep computer and military pacing intact.
          const distance = limit - projection(mover, d);
          const worker = distance === 0 && activeWorld.getComponent<UnitComponent>(unitId, 'unit');
          const ai = !!worker && accessor.get(aiStatesCodec).has(worker.owner);
          if (distance > 0 || (worker && (isPlayerTaskedVillager(worker.owner, worker.unitType, ai)
            || playerFishing(worker.owner, worker.unitType, ai)))) {
            return { kind: 'wait', lineUp: { cell: mover.position, axis: laneAxis, offset } };
          }
        }
        return { kind: 'wait' };
      }
      if (election.starved) {
        onStarvationRelief?.({ unitId: mover.id, tick: activeWorld.tick, waited: election.waited });
      }
      // The election is final. It is the only rule here that weighs the whole
      // jam, and it names exactly one winner; the co-located rules below judge
      // a single cell and would veto that winner for standing behind a
      // better-placed neighbour — which is a deadlock, because the neighbour is
      // waiting on the election the winner just won. Two wood carriers and two
      // villagers sat one step from their lumber camp for ten thousand ticks
      // that way, with the AI's wood income stuck at seven.
      return { kind: 'proceed', laneAxis };
    }

    // Only the front of a line can leave this cell. A lower-id follower
    // cannot take the turn from a crossing leader while it waits for its
    // own leader. Otherwise those three form a cycle even with both exits free.
    const occupants = lanes.get(originKey)!;
    if (occupants.length > 1) {
      const leaders = new Map<string, TrafficUnitSnapshot>();
      for (const peer of occupants) {
        if (!participating(peer)) continue;
        // A gather order can start after the snapshot, before that worker
        // has tried a step. Keep its place in this line until it chooses one.
        const flow = directionFor(peer) ?? direction;
        const key = flow.x + ',' + flow.y;
        const front = leaders.get(key);
        const lead = front ? projection(peer, flow) - projection(front, flow) : 0;
        if (!front || lead > 0 || (lead === 0 && peer.id < front.id)) leaders.set(key, peer);
      }
      if (leaders.get(direction.x + ',' + direction.y) !== mover) return { kind: 'wait' };
      for (const peer of leaders.values()) {
        if (peer.id >= mover.id) continue;
        const flow = directionFor(peer)!;
        const ahead = { x: peer.position.x + flow.x, y: peer.position.y + flow.y };
        if (!isCellPassableForUnit(peer.id, ahead.x, ahead.y, activeWorld)) continue;
        if (!lanes.get(laneKey(mover.owner, ahead))?.some(participating)) return { kind: 'wait' };
      }
    }
    // Two independent origins may both be facing an empty gap.
    if (!deps.legacyReplay) destinationReservations.set(destinationKey, mover.id);
    originReservations.set(originKey, mover.id);
    return { kind: 'proceed', laneAxis };
  }

  return { resolveMovementTraffic };
}
