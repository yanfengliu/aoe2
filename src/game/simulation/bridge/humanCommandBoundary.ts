// The engine queue is not serialized. Keep accepted human orders separately
// through pause, save and recording start. Only the live tick loop submits them.
// Superseding an automatic intention therefore cannot delete a human waypoint.
import type { CommandPrecheckResult } from 'civ-engine';
import type { GameCommands } from '../commands';
import { assertSnapshotReady, beginLiveTick, currentHumanGesture, withCommandTransfer } from '../commandTransfer';
import {
  clonePendingCommand, drainPendingCommands,
  type AgentDispatchObserver, type PendingCommand, type PendingCommandsQueue,
} from '../dispatcher';
import { HUMAN_PLAYER_ID } from '../prototypeScenario';
import type { SaveBlob } from '../saveSchema';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { TIER_3_SLOTS } from './bridgeStateSerialize';
import { isHumanCommand, validateHumanCommands, type HumanCommand, type HumanCommandType } from './humanCommandCodec';
import type { GameWorld } from './pureHelpers';
import { removePendingUnitCommands } from './pendingCommandQuery';
import { flushPendingCommandsState } from './tier3SyncSystem';

const slot = TIER_3_SLOTS.pendingHumanCommands;

export function admitHumanCommand<K extends HumanCommandType>(
  world: GameWorld, type: K, data: GameCommands[K],
): CommandPrecheckResult<K> {
  return stage(world, currentHumanGesture(world), type, data);
}

// Engine validators also serve AI players. A parked gesture must meet
// the ownership checks normally made by the live selection facade.
function humanOwnsActors(world: GameWorld, { data }: HumanCommand, phase: 'admit' | 'restore'): boolean {
  // A missing actor on restore still deserves its recorded engine rejection.
  // A present actor is controlled by its current owner, including after conversion.
  const restoring = phase === 'restore';
  const controlled = (actor: { owner: number | null } | undefined) =>
    actor === undefined ? restoring : actor.owner === HUMAN_PLAYER_ID;
  const ownsUnit = (id: number) => controlled(world.getComponent(id, 'unit'));
  if ('unitId' in data) return ownsUnit(data.unitId);
  if ('unitIds' in data) return data.unitIds.every(ownsUnit);
  if ('buildingId' in data) return controlled(world.getComponent(data.buildingId, 'building'));
  if ('builderId' in data) {
    return ownsUnit(data.builderId) && (data.additionalBuilderIds ?? []).every(ownsUnit);
  }
  if ('sheepId' in data) {
    const sheep = world.getComponent(data.sheepId, 'resource');
    if (sheep?.resourceType !== 'sheep') return restoring;
    return controlled(sheep) && (restoring || sheep.amount > 0);
  }
  if ('entityId' in data) {
    return controlled(world.getComponent(data.entityId, 'unit') ?? world.getComponent(data.entityId, 'building'));
  }
  return data.playerId === HUMAN_PLAYER_ID;
}

function stage<K extends HumanCommandType>(
  world: GameWorld, queue: PendingCommandsQueue, type: K, data: GameCommands[K],
): CommandPrecheckResult<K> {
  const result = world.precheckCommand(type, data);
  if (!result.accepted) return result;
  const command = { type, data };
  if (!isHumanCommand(command) || !humanOwnsActors(world, command, 'admit')) {
    return { ...result, accepted: false, code: 'invalid_human_order', message: 'Invalid order.' };
  }
  queue.push(clonePendingCommand(command));
  return result;
}

// Reject invalid source checkpoints before either playback or an exact
// scrub can load them. The initial snapshot may be a restored save with
// stale orders. Its actual submission result belongs to the next tick.
export function assertReplayAdmission(world: GameWorld, commands: readonly HumanCommand[]): void {
  const staged: PendingCommandsQueue = [];
  for (const { type, data } of commands) {
    const result = stage(world, staged, type, data);
    if (!result.accepted) {
      throw new Error(`Replay admission failed at tick ${world.tick} for ${type}: ${result.message}`);
    }
  }
}

// The actor's full queue may be about to go away. Let the construction
// handler recheck after earlier orders have actually run.
export function pendingBuilderReplacement(world: GameWorld, id: number): boolean {
  return currentHumanGesture(world).some(order => {
    if (order.type === 'building.placeConfirm') return !order.data.queue
      && (order.data.builderId === id || order.data.additionalBuilderIds?.includes(id));
    if (order.type === 'unit.move' || order.type === 'unit.contextAtEntity') {
      return order.data.unitId === id && !order.data.queue;
    }
    return (order.type === 'unit.stop' || order.type === 'unit.context' || order.type === 'unit.dropOff')
      && order.data.unitId === id;
  });
}

function requestsShelter(command: PendingCommand, id: number): boolean {
  if (command.type === 'building.action') return command.data.actionType === 'ring-town-bell';
  if (command.type === 'unit.seekShelter') return command.data.unitId === id;
  return (command.type === 'unit.context' || command.type === 'unit.contextAtEntity')
    && command.data.garrison === true && command.data.unitId === id;
}

// A Shift append behind an order to take cover still waits for that job.
// A plain replacement can stop someone walking to the door, but cannot
// take work away from a Villager already through it.
function gatherIntent(queue: PendingCommandsQueue, index: number, id: number) {
  const command = queue[index]!;
  if (requestsShelter(command, id)) return 'keep';
  if (!queue.some((prior, i) => i < index && requestsShelter(prior, id))) return 'replace';
  const queued = (command.type === 'unit.move' || command.type === 'unit.contextAtEntity') && command.data.queue;
  return queued ? 'keep' : 'sheltered';
}

interface BoundaryDeps {
  world: GameWorld;
  systemMode: 'live' | 'replay';
  schema: SaveBlob['schema'] | undefined;
  accessor: BridgeStateAccessor;
  ai: PendingCommandsQueue;
  enqueueRejection(message: string): void;
  clearMonkTask(unitId: number): void;
}

export function createHumanCommandBoundary(deps: BoundaryDeps) {
  const { world, systemMode, schema, accessor, ai, enqueueRejection } = deps;
  const saved = schema === 3 ? world.getState(slot) : [];
  validateHumanCommands(saved);
  for (const [index, command] of saved.entries()) {
    if (!humanOwnsActors(world, command, 'restore')) {
      const source = systemMode === 'live' ? 'Save' : 'Replay';
      throw new Error(`${source} admission failed at tick ${world.tick} for ${slot}[${index}]: Player does not control the actor.`);
    }
  }
  // Playback only needs the recorded world slot. It has no live input queue.
  const pending = systemMode === 'live' ? saved.map(clonePendingCommand) : [];

  function publish(): void {
    world.setState(slot, pending.map(clonePendingCommand));
  }

  // Only system intentions compete with human movement. A shift waypoint
  // cannot erase a prior human leg. Construction takes precedence over
  // automatic gathering once a worker actually gets the new site.
  function replaceStandingOrders(queue: PendingCommandsQueue, index: number): void {
    const command = queue[index]!;
    switch (command.type) {
      case 'unit.move':
      case 'unit.context':
      case 'unit.contextAtEntity':
      case 'monk.contextAtEntity':
      case 'unit.attackMove':
      case 'unit.attackGround':
      case 'monk.dropRelic':
      case 'unit.dropOff':
      case 'unit.stop':
      case 'unit.seekShelter':
      case 'unit.patrol':
        // A shelter gesture suspends the worker's new job. Its handler
        // will know which workers actually found a place.
        if (ai.length) removePendingUnitCommands(ai, command.data.unitId, gatherIntent(queue, index, command.data.unitId));
        if (command.type === 'unit.move' && !command.data.queue) {
          deps.clearMonkTask(command.data.unitId);
        }
        break;
      case 'building.placeConfirm':
        if (!ai.length) break;
        for (const id of [command.data.builderId, ...(command.data.additionalBuilderIds ?? [])]) {
          removePendingUnitCommands(ai, id, 'keep');
        }
        break;
    }
  }

  function finishGesture(queue: PendingCommandsQueue, previous: number): void {
    world.runMaintenance(() => {
      if (queue.length > previous) {
        for (let i = previous; i < queue.length; i++) replaceStandingOrders(queue, i);
        world.setState(slot, queue.map(clonePendingCommand));
        flushPendingCommandsState(world, ai);
      }
      accessor.flushBeforeTick();
    });
  }

  if (systemMode === 'live') {
    world.runMaintenance(publish);
    // SessionRecorder takes its own snapshots directly via this public entry
    // point. A listener inside submitWithResult must not see a half-sent FIFO.
    const serialize = world.serialize.bind(world);
    world.serialize = (options) => {
      assertSnapshotReady(world);
      return serialize(options);
    };
  }

  // One publication per gesture, including the AI evictions and dirty
  // accessor writes performed by the facade after individual admissions.
  function gesture<Args extends unknown[], Result>(issue: (...args: Args) => Result) {
    return (...args: Args): Result => {
      if (systemMode !== 'live') throw new Error('Cannot admit a human command during replay.');
      return withCommandTransfer(world, pending, () => {
        const previous = pending.length;
        try {
          return issue(...args);
        } finally {
          finishGesture(pending, previous);
        }
      });
    };
  }

  function drain(observer?: AgentDispatchObserver): void {
    beginLiveTick(world);
    if (!pending.length && !ai.length) return;
    if (systemMode !== 'live') throw new Error('Replay cannot drain live commands.');
    withCommandTransfer(world, null, () => {
      if (pending.length > 0) {
        let attempted = 0;
        try {
          for (const { type, data } of pending) {
            const result = world.submitWithResult(type, data);
            attempted++;
            if (!result.accepted) enqueueRejection(result.message || 'Your order could no longer be carried out.');
          }
        } finally {
          pending.splice(0, attempted);
          world.runMaintenance(() => {
            publish();
            accessor.flushBeforeTick();
          });
        }
      }
      drainPendingCommands(world, ai, observer);
    });
  }

  // The checkpoint can include a gesture after the last completed tick.
  // Only reproduce admission here. Recorded submissions still drive the next
  // tick, and no live FIFO is retained or drained in a replay world.
  function replayInputs(commands: readonly HumanCommand[]): void {
    if (systemMode !== 'replay') throw new Error('Checkpoint input requires a replay world.');
    withCommandTransfer(world, null, () => {
      const staged: PendingCommandsQueue = [];
      // The source was checked before replay. A fork can have since
      // removed a unit or spent the resources. Only stage gestures still
      // possible here. The engine records the actual submission and any
      // rejection on the next tick, and selfCheck still compares all state.
      for (const { type, data } of commands) stage(world, staged, type, data);
      finishGesture(staged, 0);
    });
  }

  return { gesture, drain, replayInputs };
}
