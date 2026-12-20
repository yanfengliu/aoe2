import type { Position } from 'civ-engine';

import { ANIMAL_FALL_TICKS } from '../animalStrike';
import type { ResourceComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { wildlifeStatesCodec } from './bridgeStateSerialize';
import type { CarryOnFrom } from './gatherCarryOn';
import type { GameWorld } from './pureHelpers';

// design/stats/units.csv gives 0.25 food per second. At ten ticks per
// second charge whole units to the body, even while nobody is gathering.
export const MEAT_DECAY_TICKS = 40;

export function decayCarcasses(
  world: GameWorld,
  accessor: BridgeStateAccessor,
  onEmpty: (ended: CarryOnFrom) => void,
): void {
  const wildlife = accessor.get(wildlifeStatesCodec);
  const spent: CarryOnFrom[] = [];
  for (const id of world.query('position', 'resource')) {
    const node = world.getComponent<ResourceComponent>(id, 'resource');
    if (!node) continue;
    // Publish the end of the roll once. A stationary carcass otherwise
    // sends no render change until the first food loss four seconds later.
    if (node.strikeTick !== undefined && world.tick + 1 >= node.strikeTick + ANIMAL_FALL_TICKS) {
      delete node.strikeTick;
      world.setComponent(id, 'resource', node);
    }
    const { resourceType, nextDecayTick } = node;
    if (nextDecayTick === undefined) {
      // A save made before spoilage has life state but no deadline.
      if (!node.carcass && !(resourceType === 'boar' && wildlife.get(id)?.isAlive === false)) continue;
      world.setComponent(id, 'resource', { ...node, nextDecayTick: world.tick + MEAT_DECAY_TICKS });
      continue;
    }
    if (world.tick < nextDecayTick) continue;
    // Resource-duration bonuses can leave a fractional final portion.
    const amount = node.amount > 1 + 1e-9 ? node.amount - 1 : 0;
    world.setComponent(id, 'resource', { ...node, amount, nextDecayTick: nextDecayTick + MEAT_DECAY_TICKS });
    if (amount === 0) {
      const position = world.getComponent<Position>(id, 'position')!;
      spent.push({ id, resourceType, position });
    }
  }
  // No worker should switch to another body expiring on this same tick.
  for (const body of spent) onEmpty(body);
}
