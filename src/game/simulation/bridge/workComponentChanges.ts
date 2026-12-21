import type { GathererComponent, VelocityComponent } from '../types';
import type { GameWorld } from './pureHelpers';

function sameWork(a: GathererComponent, b: GathererComponent): boolean {
  const x = a.creditTenThousandths;
  const y = b.creditTenThousandths;
  return a.gatherProgressTicks === b.gatherProgressTicks
    && a.shelter === b.shelter
    && a.automaticGather === b.automaticGather
    && a.delivery === b.delivery
    && a.shoreCatch === b.shoreCatch
    && a.afterDelivery === b.afterDelivery
    && a.task === b.task
    && a.desiredResource === b.desiredResource
    && a.hasExplicitGatherOrder === b.hasExplicitGatherOrder
    && a.targetResourceId === b.targetResourceId
    && a.dropOffBuildingId === b.dropOffBuildingId
    && a.carriedResource === b.carriedResource
    && a.carriedAmount === b.carriedAmount
    && a.carryCapacity === b.carryCapacity
    && (x === y || (x !== undefined && y !== undefined
      && x.food === y.food && x.wood === y.wood && x.gold === y.gold && x.stone === y.stone));
}

function copyWork(value: GathererComponent): GathererComponent {
  const copy = { ...value };
  if (value.creditTenThousandths) copy.creditTenThousandths = { ...value.creditTenThousandths };
  return copy;
}

// Commands, AI, movement and the economy share live components. The engine
// sees a change only via setComponent. Compare once at output, after the last
// writer, so a turn or a stockpile delivery is captured even on an early exit.
// Keys follow component lifetimes, including replacement and reused entity IDs.
export function createWorkComponentChanges(world: GameWorld): () => void {
  // A partial world may have only the output systems. The engine rejects
  // queries for component types that were never registered.
  const { components } = world.getRegistrationManifest();
  const hasWork = components.some(({ key }) => key === 'gatherer');
  const hasMotion = components.some(({ key }) => key === 'velocity');
  const work = new WeakMap<GathererComponent, GathererComponent>();
  const motion = new WeakMap<VelocityComponent, VelocityComponent>();

  function sample(publish: boolean): void {
    for (const id of hasWork ? world.query('gatherer') : []) {
      const value = world.getComponent(id, 'gatherer')!;
      const last = work.get(value);
      if (last && sameWork(value, last)) continue;
      if (publish) world.setComponent(id, 'gatherer', value);
      work.set(value, copyWork(value));
    }
    for (const id of hasMotion ? world.query('velocity') : []) {
      const value = world.getComponent(id, 'velocity')!;
      const last = motion.get(value);
      if (last && last.dx === value.dx && last.dy === value.dy) continue;
      if (publish) world.setComponent(id, 'velocity', value);
      motion.set(value, { ...value });
    }
  }

  sample(false);
  return () => sample(true);
}
