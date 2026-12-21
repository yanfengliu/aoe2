// A Stop retires orders. The unit keeps its possessions, cooldowns,
// stance and formation. Normal idle behaviour can start a new fight.
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { garrisonedUnitToBuildingCodec, trebuchetPackStatesCodec } from './bridgeStateSerialize';
import { admitHumanCommand } from './humanCommandBoundary';
import { endPatrol } from './patrolCommandOps';
import type { GameCommands, GameWorld } from './pureHelpers';
import type { QueuedEntityOrderOps } from './queuedEntityOrderOps';

export function stopSelected(world: GameWorld, selected: readonly number[]): boolean {
  let issued = false;
  for (const unitId of selected) {
    const actor = world.getEntityRef(unitId);
    if (!actor) continue;
    const result = admitHumanCommand(world, 'unit.stop', { unitId, unitGeneration: actor.generation });
    if (result.accepted) issued = true;
  }
  return issued;
}

export function registerStop(world: GameWorld, deps: {
  accessor: BridgeStateAccessor;
  humanPlayerId: number;
  clearUnitCommand(id: number): void;
  clearGathererOrder(id: number): void;
  clearMonkTask(id: number): void;
  queuedOrders: Pick<QueuedEntityOrderOps, 'wipeQueuedEntityOrders'>;
}) {
  const { accessor } = deps;
  // Handlers in this batch can see an effective Stop. This distinguishes
  // Stop on the walk in from a rejected Stop after immediate entry.
  const stopped = new Set<number>();
  let stopTick = -1;
  const available = ({ unitId, unitGeneration }: GameCommands['unit.stop']) =>
    world.isCurrent({ id: unitId, generation: unitGeneration })
    && world.getComponent(unitId, 'unit')?.owner === deps.humanPlayerId
    && !!world.getComponent(unitId, 'position')
    && !accessor.get(garrisonedUnitToBuildingCodec).has(unitId);
  world.registerValidator('unit.stop', data => available(data)
    || { code: 'cannot_stop', message: 'Select a unit you control on the map.' });
  world.registerHandler('unit.stop', data => {
    if (!available(data)) return;
    const id = data.unitId;
    if (stopTick !== world.tick) {
      stopped.clear();
      stopTick = world.tick;
    }
    stopped.add(id);
    deps.clearUnitCommand(id);
    deps.clearGathererOrder(id);
    deps.clearMonkTask(id);
    deps.queuedOrders.wipeQueuedEntityOrders(id);
    endPatrol(accessor, id);

    // Packing advances on an active walk or attack. Leave the engine
    // in its original state so it can respond to the next command.
    const gear = accessor.get(trebuchetPackStatesCodec).get(id);
    if (gear?.transitionTicksRemaining) {
      gear.transitionTicksRemaining = 0;
      accessor.markDirty(trebuchetPackStatesCodec);
    }
  });
  return (id: number) => stopTick === world.tick && stopped.has(id);
}
