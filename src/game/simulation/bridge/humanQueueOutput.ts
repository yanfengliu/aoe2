import { monkTasksCodec, TIER_3_SLOTS } from './bridgeStateSerialize';
import type { GameWorld } from './pureHelpers';

export const HUMAN_QUEUE_OUTPUT = 'aoe2HumanQueueOutput';

// A click between checkpoints and a direct submission can record exactly
// the same command. Publish the actual queue even when empty. A move can
// also cancel a Monk's task before the recorder takes its first snapshot.
// Include the task map on move ticks whether that cancellation was already
// in the snapshot or happens during execution. The normal output tail still
// writes the final state of any dirty codec after this system.
export function registerHumanQueueOutput(world: GameWorld): void {
  let moved = false;
  world.onCommandExecution(result => {
    if (result.executed && result.commandType === 'unit.move') moved = true;
  });
  world.onTickFailure(() => { moved = false; });

  function publish(slot: string) {
    const value = world.getState(slot);
    if (value !== undefined) world.setState(slot, value);
  }

  world.registerSystem({
    name: HUMAN_QUEUE_OUTPUT,
    phase: 'output',
    execute() {
      publish(TIER_3_SLOTS.pendingHumanCommands);
      if (moved) publish(monkTasksCodec.slot);
      moved = false;
    },
  });
}
