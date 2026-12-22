import type { TrainableUnitType } from './unitTypes';
import type { ResearchableTechnologyType } from './technologyTypes';

/** An order already charged and saved by its building. */
export interface ProductionQueueEntry {
  kind: 'unit' | 'technology';
  label: string;
  unitType?: TrainableUnitType;
  technologyType?: ResearchableTechnologyType;
  remainingTicks: number;
  totalTicks: number;
  isBlocked: boolean;
}

/** A preview of an existing command before the tick that charges it. */
export type ProductionReservation =
  | { kind: 'unit'; type: TrainableUnitType }
  | { kind: 'technology'; type: ResearchableTechnologyType };
