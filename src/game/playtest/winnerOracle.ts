// The runner scores a finished game from the bridge's final roster.
// During play the observer can still report the conquest census alone.

import { areAllied, teamOf } from '../simulation/alliances';
import { isConstructionStarted } from '../simulation/bridge/unstartedFoundations';
import { countsForConquestBuilding, countsForConquestUnit } from '../simulation/conquest';
import type { EconomyState, MatchState } from '../simulation/types';

export interface PerOwnerEntityCounts {
  [ownerId: number]: { units: number; buildings: number; team?: number };
}

export interface WinnerObservation {
  counts: PerOwnerEntityCounts;
  match: Pick<MatchState, 'outcome' | 'winCondition' | 'winningPlayerIds'>;
}

export type WinnerResult =
  | { kind: 'winner'; ownerId: number }
  | { kind: 'team'; teamId: number; ownerIds: number[] }
  | { kind: 'finished'; outcome: 'victory' | 'defeat'; ownerIds: number[] }
  | { kind: 'in-progress'; aliveOwners: number[] }
  | { kind: 'tie' };

/**
 * The observer sees each surviving owner, including anyone whose last
 * soldiers are aboard a ship. Never add those units to the map.
 */
export function entityCountsByOwner(
  economy: Pick<EconomyState, 'units' | 'buildings' | 'conquest'>,
): PerOwnerEntityCounts {
  const counts: PerOwnerEntityCounts = {};
  const { conquest } = economy;
  const slot = (owner: number) => counts[owner] ??= { units: 0, buildings: 0 };
  for (const [owner, units] of Object.entries(conquest?.shelteredUnits ?? {})) {
    slot(Number(owner)).units = units;
  }
  for (const unit of economy.units) {
    if (countsForConquestUnit(unit.unitType, conquest?.legacyReplay)) slot(unit.owner).units++;
  }
  for (const building of economy.buildings) {
    if (!isConstructionStarted(building) || !countsForConquestBuilding(building.buildingType, conquest?.legacyReplay)) continue;
    slot(building.owner).buildings++;
  }
  for (const [owner, team] of Object.entries(conquest?.teams ?? {})) {
    const count = counts[Number(owner)];
    if (count) count.team = team;
  }
  return counts;
}

export function extractWinner(counts: PerOwnerEntityCounts, match?: WinnerObservation['match']): WinnerResult {
  if (match?.outcome === 'draw') return { kind: 'tie' };
  const outcome = match?.outcome;
  const finished = outcome === 'victory' || outcome === 'defeat';
  const ownerIds = finished
    ? [...(match?.winningPlayerIds ?? [])]
    : Object.entries(counts).filter(([, c]) => c.units > 0 || c.buildings > 0).map(([id]) => Number(id));
  ownerIds.sort((a, b) => a - b);
  if (ownerIds.length === 1) return { kind: 'winner', ownerId: ownerIds[0]! };

  // Equal individual scores don't imply a team victory, even between allies.
  const teams = new Map<number, number>();
  for (const owner of ownerIds) {
    const team = counts[owner]?.team;
    if (team !== undefined) teams.set(owner, team);
  }
  const first = ownerIds[0];
  if (first !== undefined && match?.winCondition !== 'score' && ownerIds.every(owner => areAllied(teams, first, owner))) {
    return { kind: 'team', teamId: teamOf(teams, first), ownerIds };
  }
  // A personal defeat can end the match before any single side has won.
  if (finished) return { kind: 'finished', outcome, ownerIds };
  return ownerIds.length ? { kind: 'in-progress', aliveOwners: ownerIds } : { kind: 'tie' };
}
