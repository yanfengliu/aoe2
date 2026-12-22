import { TIER_3_SLOTS } from './bridgeStateSerialize';
import { isHumanCommand } from './humanCommandCodec';
import { hasPendingUnitCommand } from './pendingCommandQuery';
import type { GameWorld } from './pureHelpers';

type JobCheck = (unitId: number) => boolean;
const noJobs: JobCheck = () => false;

// Between clicks, a player can give another order before the first one has
// reached the simulation. Automatic intentions still yield to the player.
function pendingJobs(raw: unknown): JobCheck {
  if (!Array.isArray(raw) || !raw.length) return noJobs;
  const orders = raw.filter(isHumanCommand);
  const busy = new Map<number, boolean>();
  // Delete removes the actor without giving it a standing unit command.
  for (const order of orders) {
    if (order.type === 'entity.delete') busy.set(order.data.entityId, true);
  }
  return id => {
    if (!busy.has(id)) busy.set(id, hasPendingUnitCommand(orders, id));
    return busy.get(id)!;
  };
}

// The bell asks every frame. The human boundary publishes a new array on
// admission, restore and drain, so even a paused game sees a new job at once.
export function createPendingIdleJobs(world: GameWorld): () => JobCheck {
  let previous: unknown;
  let check = noJobs;
  return () => {
    const published = world.getState(TIER_3_SLOTS.pendingHumanCommands);
    if (published !== previous) {
      previous = published;
      check = pendingJobs(published);
    }
    return check;
  };
}
