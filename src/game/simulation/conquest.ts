import { isWallLineBuilding } from './gates';
import type { BuildingType, UnitType } from './types';

// DE English strings, 30568, line 7506. Relics are resources. An embarked
// unit keeps its own type and owner even when its transport is exempt.
export function countsForConquestUnit(type: UnitType, legacyReplay = false): boolean {
  return legacyReplay || (type !== 'trade-cart' && type !== 'trade-cog'
    && type !== 'fishing-ship' && type !== 'transport-ship');
}

// Construction must also have started (unstartedFoundations.ts).
export function countsForConquestBuilding(type: BuildingType, legacyReplay = false): boolean {
  return legacyReplay || (type !== 'farm' && type !== 'fish-trap' && !isWallLineBuilding(type));
}

/** Supplement the economy's map rows without inventing locations for passengers. */
export interface ConquestInfo {
  shelteredUnits: Record<number, number>;
  teams: Record<number, number>;
  legacyReplay: boolean;
}
