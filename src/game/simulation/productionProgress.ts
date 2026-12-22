import type { PopulationState, ProductionQueueEntry } from './types';
import { POP_HARD_CAP } from './bridge/bridgeConstants';

/** Whether the queue's first item is a unit waiting for room in the population. */
export function headWaitsForHousing(
  queue: readonly ProductionQueueEntry[],
  population: PopulationState | null,
): boolean {
  const head = queue[0];
  return Boolean(head && head.kind === 'unit' && head.isBlocked
    && population && population.current >= population.cap);
}

/** The item the building is working on now: the first, unless it is a unit
 *  waiting for houses, when the first technology behind it is researched in its
 *  place (spec §6.10), or nothing. */
export function progressingEntryIndex(
  queue: readonly ProductionQueueEntry[],
  population: PopulationState | null,
): number {
  if (queue.length === 0) return -1;
  if (!headWaitsForHousing(queue, population)) return 0;
  return queue.findIndex((entry, index) => index > 0 && entry.kind === 'technology' && entry.technologyType);
}

export function atPopulationLimit(population: PopulationState): boolean {
  return population.rawSupply > population.cap || population.cap >= POP_HARD_CAP;
}

export function waitingAtExit(entry: ProductionQueueEntry | undefined | null): boolean {
  return entry?.kind === 'unit' && entry.isBlocked && entry.remainingTicks === 0;
}

// The active order, technology research and a trained unit waiting at
// the exit each occupy one place. Historical queues drain in full.
export const PRODUCTION_QUEUE_LIMIT = 15;
export const TRAINING_BATCH_SIZE = 5;
export const QUEUE_FULL = `Queue is full (${PRODUCTION_QUEUE_LIMIT}/${PRODUCTION_QUEUE_LIMIT}).`;
