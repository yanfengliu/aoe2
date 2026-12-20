import { buildingAppearance, regional, streets } from '../../game/content/buildingAppearance';
import { villagerModel } from '../../game/content/villagerAppearance';
import type { ArchitectureStyle } from '../../game/simulation/architectureStyles';
import type {
  BuildingType,
  ProjectedEntityView,
  ResourceKind,
  UnitActiveVerb,
  UnitType,
} from '../../game/simulation/types';
import { hash01, type VoxelPart } from '../voxel/aoeVoxelRecipeTypes';
import { unitVisualProfile, type UnitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import type { ArtworkId } from './artwork';

export const buildingModels: Record<BuildingType, ArtworkId> = {
  'town-center': 'town',
  house: 'cottage',
  mill: 'mill',
  'lumber-camp': 'logging',
  'mining-camp': 'mining',
  barracks: 'barracks',
  'watch-tower': 'watch',
  'bombard-tower': 'tower',
  stable: 'stable',
  'archery-range': 'range',
  blacksmith: 'forge',
  market: 'market',
  'siege-workshop': 'workshop',
  monastery: 'chapel',
  university: 'university',
  castle: 'keep',
  wonder: 'wonder',
  'stone-wall': 'stoneWall',
  'palisade-wall': 'stockade',
  'stone-gate': 'gate',
  'palisade-gate': 'timberGate',
  farm: 'farm',
  dock: 'dock',
  outpost: 'outpost',
  'fish-trap': 'fishTrap',
};

const families = new Map<ArtworkId, ArtworkId>();
for (const set of Object.values(regional)) {
  for (const [type, id] of Object.entries(set)) families.set(id, buildingModels[type as BuildingType]);
}

export function buildingFamily(model: ArtworkId): ArtworkId {
  return families.get(model) ?? model;
}

for (const houses of Object.values(streets)) {
  for (const model of houses) families.set(model, 'cottage');
}

export function buildingModel(type: BuildingType, style?: ArchitectureStyle, x?: number, y?: number): ArtworkId {
  return buildingAppearance(type, style, x, y) ?? buildingModels[type];
}

export const resourceModels: Record<ResourceKind, ArtworkId> = {
  'berry-bush': 'berries',
  'gold-mine': 'gold',
  'stone-mine': 'limestone',
  boar: 'boar',
  deer: 'deer',
  fish: 'fish',
  sheep: 'sheep',
  wolf: 'wolf',
  tree: 'oak',
  relic: 'relic',
  farm: 'farm',
};

export function mountModel(profile: UnitVisualProfile): ArtworkId | undefined {
  const { mount, tier } = profile;
  if (mount === 'none') return undefined;
  if (mount !== 'horse') return mount;
  if (tier >= 2 || profile.signature === 'mail-barding') return 'barded';
  return 'horse';
}

export function workTool(verb: UnitActiveVerb | undefined): ArtworkId | undefined {
  if (verb === 'building') return 'mallet';
  if (verb === 'chopping') return 'hatchet';
  if (verb === 'butchering' || verb === 'striking') return 'sidearm';
  if (verb === 'mining') return 'pick';
  if (verb === 'foraging' || verb === 'gathering') return 'fruitBasket';
  return undefined;
}

export function unitModel(type: UnitType, profile: UnitVisualProfile): ArtworkId {
  const { role, weapon, tier, signature } = profile;
  if (weapon === 'staff') return type === 'missionary' ? 'monk' : 'friar';
  if (role === 'villager') return 'villager';
  if (role === 'ship') {
    if (type === 'fishing-ship') return 'fishingBoat';
    if (type === 'transport-ship') return 'ferry';
    if (type === 'trade-cog') return 'merchantCog';
    if (signature === 'dragon-prow') return 'dragonBoat';
    if (signature === 'turtle-shell') return 'turtleBoat';
    if (weapon === 'ship-cannon') return 'seaFort';
    if (weapon === 'ship-fire') return tier === 1 ? 'fireRaft' : 'swiftRaft';
    if (weapon === 'ship-powder') return tier === 1 ? 'demolition' : 'heavyDemolition';
    return tier === 3 ? 'galleon' : tier === 2 ? 'trireme' : 'longship';
  }
  if (role === 'siege') {
    if (weapon === 'stone-thrower') return 'catapult';
    if (weapon === 'bolt-thrower') return 'scorpion';
    if (weapon === 'cannon') return 'bombard';
    if (weapon === 'ram') return tier === 3 ? 'siegeRam' : tier === 2 ? 'cappedRam' : 'ram';
    return weapon === 'trebuchet' ? 'trebuchet' : 'cart';
  }
  if (signature === 'wagon-plating') return 'warWagon';
  if (type.includes('samurai')) return 'samurai';
  if (type.includes('teutonic-knight')) return 'templar';
  if (type === 'two-handed-swordsman') return 'veteran';
  if (type === 'champion' || type === 'paladin') return 'champion';
  if (type.includes('jaguar-warrior') || type.includes('eagle-warrior')) return 'warrior';
  if (signature === 'woad-paint') return 'woad';
  if (signature === 'wolf-pelt') return 'berserker';
  if (signature === 'shield-boss') return 'huskarl';
  if (weapon === 'polearm' || weapon === 'halberd') return 'pike';
  if (weapon === 'javelin') return type.includes('axeman') ? 'swordsman' : 'lancer';
  if (weapon === 'mounted-gun') return 'conquistador';
  if (weapon === 'crossbow') {
    if (signature === 'bolt-magazine') return 'chuKoNu';
    return type === 'arbalest' ? 'arbalest' : 'marksman';
  }
  if (weapon === 'longbow') return 'longbow';
  if (weapon === 'bow' || weapon === 'mounted-bow') return 'archer';
  if (weapon === 'lance' && tier === 1) return 'horseman';
  if (type === 'camel') return 'camelRider';
  if (profile.mount !== 'none') return type === 'scout' ? 'guard' : tier >= 2 ? 'knight' : 'rider';
  if (type === 'man-at-arms' || type === 'petard') return 'guard';
  if (type === 'long-swordsman') return 'knight';
  if (weapon === 'hand-cannon') return 'janissary';
  return 'swordsman';
}

const stone = ['limestone', 'stoneLedge', 'splitStone'] as const;
const ore = ['gold', 'goldVein', 'goldLode'] as const;
const bushes = ['berries', 'berryTrail', 'berryDome'] as const;

// An even row contributes zero, an odd row one or two. Do the same for
// columns. Neighbours differ and a two by two patch has all three shapes,
// even if part of the patch was gathered or hidden by fog.
function patchVariant(x: number, y: number): number {
  const column = x & 1 ? (hash01(x, 0, 471) < 0.5 ? 1 : 2) : 0;
  const row = y & 1 ? (hash01(0, y, 373) < 0.5 ? 1 : 2) : 0;
  return (column + row) % 3;
}

function standingTree(x: number, y: number): ArtworkId {
  const t = hash01(x, y, 312);
  if (t < 0.26) return t < 0.16 ? 'pine' : 'fir';
  if (t < 0.45) return t < 0.362 ? 'elm' : 'cedar';
  if (t < 0.651) return t < 0.586 ? 'birch' : 'maple';
  return t < 0.761 ? 'linden' : 'oak';
}

/** The same chooser drives model display and suppression of the original
 * proxy bodies. Legacy entities keep their complete recipes. Hit tests use
 * the presented surfaces where available. */
export function modelFor(view: ProjectedEntityView): ArtworkId | undefined {
  switch (view.layer) {
    case 'building': {
      if (view.visualVariant === 'construction') {
        // Fog remembers a site but withholds its HP. Give the memory a
        // neutral open frame, independent of live progress and elapsed time.
        if (view.isMemory) return 'framing';
        // Older projected views have HP alone. A live site starts at
        // ten percent health and can take hits without losing work.
        const progress = view.buildProgress ?? (view.maxHp && view.maxHp > 0 ? (view.currentHp ?? 0) / view.maxHp : 0);
        return progress < 1 / 3 ? 'footings' : progress < 2 / 3 ? 'framing' : 'hoist';
      }
      return buildingModel(view.entityType as BuildingType, view.architecture, view.x, view.y);
    }
    case 'resource': {
      if (view.entityType === 'stone-mine') return stone[patchVariant(view.x, view.y)];
      if (view.entityType === 'gold-mine') return ore[patchVariant(view.x, view.y)];
      if (view.entityType === 'berry-bush') return bushes[patchVariant(view.x, view.y)];
      if (view.entityType === 'tree') {
        const species = standingTree(view.x, view.y);
        if (!view.woodPile || view.isMemory) return species;
        if (species === 'birch') return view.woodPile === 3 ? 'cutBirch' : 'lastBirch';
        return view.woodPile === 3 ? 'cutTrunk' : 'lastTrunk';
      }
      return resourceModels[view.entityType as ResourceKind];
    }
    case 'unit': {
      const type = view.entityType as UnitType;
      const profile = unitVisualProfile(type);
      if (!profile) return undefined;
      if (type === 'villager') return villagerModel(view.id);
      return unitModel(type, profile);
    }
    default:
      return undefined;
  }
}

export function visibleModelEffect(part: VoxelPart): boolean {
  return part.surface === 'shadow';
}
