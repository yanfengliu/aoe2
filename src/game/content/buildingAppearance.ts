import type { ArchitectureStyle } from '../simulation/architectureStyles';
import type { BuildingType } from '../simulation/types';
import { hash01 } from './visualHash';

// Variants keep the proportions and the owner's markings of the shared
// building family. The same lookup applies to the placement preview.
export const regional = {
  'central-european': {
    'town-center': 'alpineHall',
    house: 'alpineHouse',
    monastery: 'alpineAbbey',
    castle: 'alpineKeep',
    wonder: 'alpineWonder',
  },
  'middle-eastern': {
    'town-center': 'oasisHall',
    house: 'oasisHouse',
    monastery: 'oasisAbbey',
    castle: 'oasisKeep',
    wonder: 'oasisWonder',
  },
  'east-asian': {
    'town-center': 'pagodaHall',
    house: 'pagodaHouse',
    monastery: 'pagodaAbbey',
    castle: 'pagodaKeep',
    wonder: 'pagodaWonder',
  },
  mediterranean: {
    'town-center': 'lagoonHall',
    house: 'lagoonHouse',
    monastery: 'lagoonAbbey',
    castle: 'lagoonKeep',
    wonder: 'lagoonWonder',
  },
  mesoamerican: {
    'town-center': 'templeHall',
    house: 'templeHouse',
    monastery: 'templeAbbey',
    castle: 'templeKeep',
    wonder: 'templeWonder',
  },
} as const satisfies Record<Exclude<ArchitectureStyle, 'western-european'>, Partial<Record<BuildingType, string>>>;

// The occupied tile selects a frontage. Entity IDs and fog visibility can
// change on save, conversion and rewind. The lot stays the same throughout.
export const streets = {
  'western-european': ['cottage', 'cottage', 'croft', 'gable'],
  'central-european': ['alpineHouse', 'alpineCourt'],
  'middle-eastern': ['oasisHouse', 'oasisCourt'],
  'east-asian': ['pagodaHouse', 'pagodaCourt'],
  mediterranean: ['lagoonHouse', 'lagoonCourt'],
  mesoamerican: ['templeHouse', 'templeCourt'],
} as const satisfies Record<ArchitectureStyle, readonly string[]>;

export function buildingAppearance(type: BuildingType, style?: ArchitectureStyle, x?: number, y?: number) {
  if (type === 'house' && x !== undefined && y !== undefined) {
    const houses = streets[style ?? 'western-european'] ?? streets['western-european'];
    return houses[Math.floor(hash01(x, y, 401) * houses.length)] ?? houses[0]!;
  }
  if (style && style !== 'western-european') {
    const set = regional[style];
    return set?.[type as keyof typeof set];
  }
  return undefined;
}
