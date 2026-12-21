import {
  isInfantryUnit,
  isMeleeUnit,
  isMountedUnit,
  isSiegeUnit,
  unitAttackRange,
} from './prototypeUnitRules';
import { civGarrisonCapacityBonus, civHouseGarrisonCapacity } from './civBuildingBonuses';
import { isMonasticUnit } from './monasticUnits';
import { isWaterUnit } from './unitDomain';
import type {
  AgeType,
  BuildingType,
  ResearchableTechnologyType,
  TrainableUnitType,
  UnitType,
} from './types';

interface BuildingCombatProfile {
  attackDamage: number;
  attackRange: number;
  reloadTicks: number;
  cooldownTicks: number;
}

// Population headroom supplied per completed building (spec §6.10).
// AoE2 values: Town Center +5, House +5, Castle +20. The cap is fully
// building-derived (base STANDARD_POPULATION_CAP = 0); the player's
// starting Town Center contributes the initial +5 through the normal
// completion path, and houses, extra TCs, and Castles add from there.
const BUILDING_POPULATION_PROVIDED: Record<BuildingType, number> = {
  'town-center': 5,
  house: 5,
  mill: 0,
  'lumber-camp': 0,
  'mining-camp': 0,
  barracks: 0,
  'watch-tower': 0,
  'bombard-tower': 0,
  stable: 0,
  'archery-range': 0,
  blacksmith: 0,
  market: 0,
  'siege-workshop': 0,
  monastery: 0,
  university: 0,
  castle: 20,
  wonder: 0,
  'stone-wall': 0,
  'palisade-wall': 0,
  'stone-gate': 0,
  'palisade-gate': 0,
  farm: 0,
  dock: 0,
  outpost: 0,
  'fish-trap': 0,
};

// DE build times, one for one from structures.csv `build_time` x TPS (10).
// Hand-maintained until 2026-09-02, when the whole Dark Age was found running
// at roughly HALF DE's pace — house 120 ticks against DE's 250, Barracks 240
// against 500, Town Center 300 against 1500. `structureCostsAndBuildTimes`
// holds every row against the CSV now, so a divergence is a red test rather
// than a play-test finding. These are ONE-builder times: `builderWorkStep`
// applies AoE2's multi-builder curve (spec §16: 3 x base / (builders + 2)).
const BUILDING_BUILD_TIME_TICKS: Record<BuildingType, number> = {
  'town-center': 1500,
  house: 250,
  mill: 350,
  'lumber-camp': 350,
  'mining-camp': 350,
  barracks: 500,
  'watch-tower': 800,
  'bombard-tower': 800,
  stable: 500,
  'archery-range': 500,
  blacksmith: 400,
  market: 600,
  'siege-workshop': 400,
  monastery: 400,
  university: 600,
  castle: 2000,
  // structures.csv "Wonder": 3503 s -- DE's own oddly precise number. With a
  // full crew and the multi-builder curve that is minutes, not an hour.
  wonder: 35030,
  'stone-wall': 80,
  'palisade-wall': 50,
  'stone-gate': 700,
  'palisade-gate': 200,
  farm: 150,
  dock: 350,
  outpost: 150,
  'fish-trap': 530,
};

const BUILDING_SIZES: Record<BuildingType, number> = {
  'town-center': 1.4,
  house: 1.1,
  mill: 1.15,
  'lumber-camp': 1.15,
  'mining-camp': 1.15,
  barracks: 1.2,
  'watch-tower': 1.2,
  'bombard-tower': 1.35,
  stable: 1.2,
  'archery-range': 1.2,
  blacksmith: 1.2,
  market: 1.2,
  'siege-workshop': 1.2,
  monastery: 1.2,
  university: 1.2,
  castle: 1.5,
  wonder: 1.6,
  'stone-wall': 1,
  'palisade-wall': 1,
  // A gate reads slightly taller than its wall — it is the thing you aim at.
  'stone-gate': 1.15,
  'palisade-gate': 1.05,
  // M1 Farms: a 1x1 footprint; size 1 fills its single cell like the walls.
  farm: 1,
  dock: 1.2,
  outpost: 0.5,
  'fish-trap': 0.55,
};

import { BUILDING_TINTS } from './buildingTintTable';

export type { BuildingTintPalette } from './buildingTintTable';

// structures.csv hit_points at each building's FIRST age (v0.3.97 — until
// then houses had 75 HP and towers 175, prototype-era placeholders a damage
// fixture finally tripped over). The CSV's later-age rows raise military
// buildings further (1200/1500/1800/2100 for a Barracks) — that per-age
// ladder is a follow-up; the base values below are the CSV's debut rows.
const BUILDING_MAX_HP: Record<BuildingType, number> = {
  'town-center': 2400,
  house: 900,
  mill: 1000,
  'lumber-camp': 1000,
  'mining-camp': 1000,
  barracks: 1200,
  'watch-tower': 1020,
  'bombard-tower': 2220, // structures.csv hit_points
  stable: 1500,
  'archery-range': 1500,
  blacksmith: 2100,
  market: 2100,
  'siege-workshop': 2100,
  monastery: 2100,
  university: 2100,
  castle: 4800,
  wonder: 4800,
  'stone-wall': 1800,
  'palisade-wall': 250,
  // structures.csv "Gate": 2750 HP — tougher than the wall it stands in,
  // because it is the obvious place to attack.
  'stone-gate': 2750,
  'palisade-gate': 250,
  // M1 Farms: structures.csv hit_points 480.
  farm: 480,
  dock: 1800,
  outpost: 500, // structures.csv: Outpost hit points.
  'fish-trap': 50, // structures.csv: Fish Trap hit points.
};

// Line of sight of every COMPLETED building, from structures.csv
// `line_of_sight` (DE-sourced 2026-09-24; tests/content/structureLineOfSight
// holds every row). Total over the roster on purpose: until 2026-09-24 this
// was a partial map of seven types and every other building — the House, the
// Barracks, the camps, the walls — gave its owner no sight, so a raid on a
// lone House was drawn to nobody. The circle is measured from the footprint's
// centre (buildingVisionSources.ts); a foundation sees nothing until complete.
const BUILDING_VISION_RADIUS: Record<BuildingType, number> = {
  'town-center': 8,
  house: 2,
  mill: 6,
  'lumber-camp': 6,
  'mining-camp': 6,
  barracks: 6,
  'watch-tower': 10,
  'bombard-tower': 10,
  stable: 6,
  'archery-range': 6,
  blacksmith: 6,
  market: 6,
  'siege-workshop': 6,
  monastery: 6,
  university: 6,
  castle: 11,
  wonder: 8,
  'stone-wall': 2,
  'palisade-wall': 2,
  'stone-gate': 6,
  'palisade-gate': 6,
  farm: 1,
  dock: 8,
  // Its entire reason to exist; +2 per age on top (visionTechEffects).
  outpost: 6,
  'fish-trap': 1,
};

const BUILDING_COMBAT_STATES = new Map<BuildingType, BuildingCombatProfile>([
  ['dock', { attackDamage: 3, attackRange: 6, reloadTicks: 30, cooldownTicks: 0 }],
  ['town-center', { attackDamage: 5, attackRange: 6, reloadTicks: 12, cooldownTicks: 0 }],
  ['watch-tower', { attackDamage: 5, attackRange: 7, reloadTicks: 12, cooldownTicks: 0 }],
  // structures.csv: attack 120, range 8, reload 6.0s. One shot, enormous.
  ['bombard-tower', { attackDamage: 120, attackRange: 8, reloadTicks: 60, cooldownTicks: 0 }],
  ['castle', { attackDamage: 11, attackRange: 8, reloadTicks: 20, cooldownTicks: 0 }],
]);

const BUILDING_GARRISON_CAPACITY = new Map<BuildingType, number>([
  ['dock', 5], // Fishing Ships and recruits share these berths.
  ['town-center', 15], // structures.csv: "15 units (supports 5 population)".
  ['watch-tower', 5],
  ['bombard-tower', 5],
  ['castle', 20],
]);

// The production tables live in ./buildingProductionTables (extracted for the
// 500-LOC budget).
import {
  RESEARCHES_BY_BUILDING,
  TRAINABLE_UNITS_BY_BUILDING,
} from './buildingProductionTables';
import { ownerTint } from './playerColors';

// Spec §7.2's qualifying set in full. The Dock was omitted on the strength of
// a sentence in that section reading "This land-only slice has no Dock" —
// true when it was written, and false since the naval slice shipped one that
// §7.3 lists as a Dark Age unlock. A water-map opening of Dock plus Mill is an
// ordinary AoE2 opening and it could not age up.
const DARK_AGE_PREREQUISITE_BUILDINGS = new Set<BuildingType>([
  'mill',
  'lumber-camp',
  'mining-camp',
  'barracks',
  'dock',
]);

const FEUDAL_AGE_PREREQUISITE_BUILDINGS = new Set<BuildingType>([
  'stable',
  'archery-range',
  'blacksmith',
  'market',
]);

const CASTLE_AGE_PREREQUISITE_BUILDINGS = new Set<BuildingType>([
  'university',
  'siege-workshop',
  'monastery',
  'castle',
]);

export function buildingPopulationProvided(buildingType: BuildingType): number {
  return BUILDING_POPULATION_PROVIDED[buildingType];
}

export function buildingBuildTimeTicks(buildingType: BuildingType): number {
  return BUILDING_BUILD_TIME_TICKS[buildingType];
}

export function buildingSize(buildingType: BuildingType): number {
  return BUILDING_SIZES[buildingType];
}

export function buildingTint(
  buildingType: BuildingType,
  owner: number,
  isComplete: boolean,
): number {
  const palette = BUILDING_TINTS[buildingType];
  // Owners 1 and 2 take their authored shades untouched; every later owner
  // takes the enemy shade under its own hue (playerColors), so a three-player
  // skirmish has three readable sides rather than two identical ones.
  return ownerTint(
    {
      human: isComplete ? palette.humanComplete : palette.humanIncomplete,
      enemy: isComplete ? palette.enemyComplete : palette.enemyIncomplete,
    },
    owner,
  );
}

export function buildingMaxHp(buildingType: BuildingType): number {
  return BUILDING_MAX_HP[buildingType];
}

// The three land military production buildings gain hit points per age
// (structures.csv rows by age — Barracks 1200/1500/1800/2100; Stable and
// Archery Range from their Feudal debut). Everything else reads its flat
// table value. Creation derives the owner's current age; the age-up sweep
// (ageScaledHpSweep) moves standing buildings by the ratio.
const BUILDING_HP_BY_AGE: Partial<Record<BuildingType, Partial<Record<AgeType, number>>>> = {
  barracks: { 'dark-age': 1200, 'feudal-age': 1500, 'castle-age': 1800, 'imperial-age': 2100 },
  stable: { 'feudal-age': 1500, 'castle-age': 1800, 'imperial-age': 2100 },
  'archery-range': { 'feudal-age': 1500, 'castle-age': 1800, 'imperial-age': 2100 },
};

export function buildingMaxHpForAge(buildingType: BuildingType, age: AgeType): number {
  return BUILDING_HP_BY_AGE[buildingType]?.[age] ?? BUILDING_MAX_HP[buildingType];
}

export function buildingVisionRadius(buildingType: BuildingType): number {
  return BUILDING_VISION_RADIUS[buildingType];
}

export function createBuildingCombatState(
  buildingType: BuildingType,
): BuildingCombatProfile | null {
  const profile = BUILDING_COMBAT_STATES.get(buildingType);
  return profile ? { ...profile } : null;
}

export function buildingGarrisonCapacity(buildingType: BuildingType, civilization?: string, legacyReplay = false): number {
  if (buildingType === 'dock' && legacyReplay) return 10;
  return (BUILDING_GARRISON_CAPACITY.get(buildingType) ?? 0)
    + civHouseGarrisonCapacity(civilization, buildingType)
    + civGarrisonCapacityBonus(civilization, buildingType);
}

// Trained units can stay inside their own producer. These spaces are
// never shelter destinations for a Villager or a passing soldier.
const CREATED_ONLY = new Set<BuildingType>([
  'barracks', 'archery-range', 'stable', 'monastery', 'market', 'siege-workshop',
]);

export function productionCapacity(type: BuildingType, civ?: string, legacyReplay = false): number {
  return CREATED_ONLY.has(type) ? 10 : buildingGarrisonCapacity(type, civ, legacyReplay);
}

// Villagers and foot soldiers shelter in land defences. Castles take
// mounted units too. A Dock is a refuge only for Fishing Ships.
export function canGarrisonAt(
  buildingType: BuildingType,
  unitType: UnitType,
  civilization?: string,
  legacyReplay = false,
): boolean {
  if (buildingType === 'dock') return legacyReplay ? unitType === 'villager' : unitType === 'fishing-ship';
  if (buildingGarrisonCapacity(buildingType, civilization) <= 0) return false;
  // Only Khmer Houses have room, and only for villagers.
  if (buildingType === 'house') return unitType === 'villager';
  if (unitType === 'villager') {
    return true;
  }
  if (isSiegeUnit(unitType) || isWaterUnit(unitType) || unitType === 'trade-cart') {
    return false;
  }
  if (buildingType === 'castle') {
    return true;
  }
  const isFootSoldier = isInfantryUnit(unitType)
    || isMonasticUnit(unitType)
    || (!isMountedUnit(unitType) && !isMeleeUnit(unitType) && unitAttackRange(unitType) > 1);
  return (
    buildingType === 'town-center'
    || buildingType === 'watch-tower'
    || buildingType === 'bombard-tower'
  ) && isFootSoldier;
}

// Update 177723. The number of hulls and their owner's age both matter.
const DOCK_ARROWS: Record<AgeType, number> = {
  'dark-age': 0, 'feudal-age': 3, 'castle-age': 4, 'imperial-age': 5,
};

export function buildingArrowCount(
  buildingType: BuildingType,
  _garrisonedUnitsTotal: number,
  garrisonedArchers: number,
  garrisonedVillagers = 0,
  fishingShips = 0,
  age: AgeType = 'dark-age',
): number {
  switch (buildingType) {
    case 'dock':
      return Math.min(fishingShips, DOCK_ARROWS[age]);
    case 'town-center':
      // Only villagers man the Town Center, up to the structures.csv cap.
      return Math.min(10, garrisonedVillagers);
    case 'watch-tower':
      // structures.csv "Max 5 arrows" (v0.3.96): archers and villagers each
      // add an arrow to the base one; sheltering infantry add none. The
      // Teuton tower bonus, DE's flat +5 garrison, adds room, not arrows: a
      // tower of five already reaches the ceiling.
      return Math.min(5, 1 + garrisonedArchers + garrisonedVillagers);
    case 'bombard-tower':
      // One cannon, whoever shelters inside.
      return 1;
    case 'castle':
      return Math.min(5, 1 + garrisonedArchers);
    default:
      return 0;
  }
}

export function canTrainAt(buildingType: BuildingType, unitType: TrainableUnitType): boolean {
  return TRAINABLE_UNITS_BY_BUILDING.get(buildingType)?.includes(unitType) ?? false;
}

export function canResearchAt(
  buildingType: BuildingType,
  technologyType: ResearchableTechnologyType,
): boolean {
  return RESEARCHES_BY_BUILDING.get(buildingType)?.includes(technologyType) ?? false;
}

// agent-affordances A1: the three age-up techs gate on completed
// prerequisite buildings from the era being left behind. Exposed as
// data (not just predicates) so rejection messages and the agent
// snapshot can NAME the rule instead of hiding it behind a boolean.
export type AgeUpTechnologyType = 'feudal-age' | 'castle-age' | 'imperial-age';

export const AGE_ADVANCE_REQUIRED_COUNT = 2;

export function isAgeUpTechnology(
  technologyType: ResearchableTechnologyType,
): technologyType is AgeUpTechnologyType {
  return (
    technologyType === 'feudal-age'
    || technologyType === 'castle-age'
    || technologyType === 'imperial-age'
  );
}

export function agePrerequisiteBuildingTypes(
  forTech: AgeUpTechnologyType,
): readonly BuildingType[] {
  switch (forTech) {
    case 'feudal-age':
      return [...DARK_AGE_PREREQUISITE_BUILDINGS];
    case 'castle-age':
      return [...FEUDAL_AGE_PREREQUISITE_BUILDINGS];
    case 'imperial-age':
      return [...CASTLE_AGE_PREREQUISITE_BUILDINGS];
  }
}

export function buildingsThatResearch(
  technologyType: ResearchableTechnologyType,
): BuildingType[] {
  const out: BuildingType[] = [];
  for (const [buildingType, techs] of RESEARCHES_BY_BUILDING) {
    if (techs.includes(technologyType)) out.push(buildingType);
  }
  return out;
}

export function isDarkAgePrerequisiteBuilding(buildingType: BuildingType): boolean {
  return DARK_AGE_PREREQUISITE_BUILDINGS.has(buildingType);
}

export function isFeudalAgePrerequisiteBuilding(buildingType: BuildingType): boolean {
  return FEUDAL_AGE_PREREQUISITE_BUILDINGS.has(buildingType);
}

export function isCastleAgePrerequisiteBuilding(buildingType: BuildingType): boolean {
  return CASTLE_AGE_PREREQUISITE_BUILDINGS.has(buildingType);
}
