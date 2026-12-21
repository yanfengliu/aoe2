// What a VILLAGER can place, by age and prerequisite. Extracted from
// ./optionsRules.ts to keep that file under the 500-LOC budget; it answers a
// different question from the rest of that module (which asks what a BUILDING
// can produce), so it is the clean seam.

import type {
  AgeType,
  BuildableBuildingType,
  BuildingType,
  ResearchableTechnologyType,
  UnitType,
} from '../types';

/**
 * The buildings this unit may place right now. Age and building prerequisites
 * are passed in as predicates so this stays pure; the bridge owns the maps.
 */
export function buildOptionsFor(
  owner: number,
  unitType: UnitType,
  getPlayerAge: (owner: number) => AgeType,
  hasCompletedBuilding: (owner: number, buildingType: BuildingType) => boolean,
  hasOwnedWonder: (owner: number) => boolean,
  hasTechnology: (owner: number, tech: ResearchableTechnologyType) => boolean,
  /** Nomad (§5.4): the owner may place their FIRST Town Center in any age. */
  nomadFirstTownCenter = false,
  legacyReplay = false,
): BuildableBuildingType[] {
  if (unitType === 'fishing-ship') {
    // The one build that is not a villager's: a Fish Trap goes on open water,
    // where no villager can stand. Dark Age, like AoE2 and structures.csv.
    return ['fish-trap'];
  }
  if (unitType !== 'villager') {
    return [];
  }

  const options: BuildableBuildingType[] = [
    'house',
    'mill',
    'lumber-camp',
    'mining-camp',
    'barracks',
    // Palisade Wall: Dark-Age defensive option (no prereq) — the early wall vs a Dark-Age rush (campaign-7).
    'palisade-wall',
    // A wall you cannot open is a wall you have to demolish to leave, so the
    // gate is offered wherever its wall is.
    'palisade-gate',
    'farm', // M1 Farms: Dark-Age renewable food (60 wood, no prerequisite).
    // M5 naval: Dark Age, like AoE2. Placement still requires a shore, so on
    // a landlocked map it is offered but never placeable.
    'dock',
    // The Outpost is Dark Age (structures.csv) and the only cheap way to see
    // ground you do not hold: 25 wood + 10 stone, no attack.
    'outpost',
  ];

  const age = getPlayerAge(owner);
  if (age !== 'dark-age') {
    const barracks = hasCompletedBuilding(owner, 'barracks');
    if (barracks) options.push('stable', 'archery-range');
    // Older replays used a Barracks for every Feudal building.
    if (!legacyReplay || barracks) {
      options.push('blacksmith');
      if (legacyReplay || hasCompletedBuilding(owner, 'mill')) options.push('market');
      options.push('watch-tower');
    }
    if (!legacyReplay) options.push('stone-wall', 'stone-gate');
  }

  // Nomad: the landless opening's one exception — the first Town Center is
  // buildable from the Dark Age. Castle Age makes further ones ordinary.
  if (nomadFirstTownCenter) {
    options.push('town-center');
  }

  if (age === 'castle-age' || age === 'imperial-age') {
    if (!nomadFirstTownCenter) options.push('town-center');
    if (legacyReplay || hasCompletedBuilding(owner, 'blacksmith')) options.push('siege-workshop');
    options.push('monastery');
    options.push('university'); // Castle Age (structures.csv); researches Ballistics.
    options.push('castle');
    if (legacyReplay) options.push('stone-wall', 'stone-gate');
  }

  if (age === 'imperial-age' && !hasOwnedWonder(owner)) {
    options.push('wonder');
  }

  // The Bombard Tower is UNLOCKED by research rather than by age alone, so it
  // is the one entry here that asks about a technology.
  if (hasTechnology(owner, 'bombard-tower-unlock')) {
    options.push('bombard-tower');
  }

  return options;
}
