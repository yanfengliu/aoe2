import { HORSE_SCALE, METRE } from './worldScale';
import type { ProjectedEntityView, UnitType } from '../../game/simulation/types';
import { unitVisualProfile, type UnitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import { villagerModel } from '../../game/content/villagerAppearance';
import { artwork, type ArtworkId } from './artwork';
import { wheelTravel } from './rolling';
import { mountModel, unitModel } from './modelSelection';

// Metres of travel per walk cycle, measured from the fore-aft sweep of
// both soles over their stance intervals before scaling to the map.
const cycle: Partial<Record<ArtworkId, number>> = {
  villager: 1.27,
  farmer: 1.27,
  matron: 0.969,
  guard: 1.29,
  knight: 1.357,
  champion: 1.189,
  monk: 1.186,
  archer: 1.24,
  longbow: 1.24,
  pike: 1.143,
  warrior: 1.263,
  janissary: 1.27,
  swordsman: 1.207,
  huskarl: 1.207,
  berserker: 1.207,
  woad: 1.207,
  marksman: 1.198,
  arbalest: 1.198,
  chuKoNu: 1.198,
  samurai: 1.287,
  lancer: 1.225,
  veteran: 1.554,
  templar: 1.045,
  friar: 1.284,
};
export function humanScale(profile: UnitVisualProfile): number {
  return METRE * (1 + 0.009 * profile.tier + (profile.elite ? 0.016 : 0));
}

export function mountScale(profile: UnitVisualProfile): number {
  if (profile.mount === 'elephant') return METRE * 0.819;
  if (profile.mount === 'camel') return METRE * 0.994;
  return HORSE_SCALE;
}

export const FORWARD_SCALE = 1.095;

export function footStride(entity: ProjectedEntityView, fallback: number): number {
  const type = entity.entityType as UnitType;
  const profile = unitVisualProfile(type);
  if (!profile || profile.role === 'ship') return fallback;
  if (profile.role === 'siege' || profile.signature === 'wagon-plating') {
    const key = unitModel(type, profile);
    return artwork[key].axles ? wheelTravel(key, profile) : fallback;
  }
  if (profile.mount !== 'none') {
    const mount = mountModel(profile);
    const travel = mount === 'camel' ? 0.895 : mount === 'elephant' ? 1.302 : mount === 'barded' ? 1.488 : 1.594;
    return travel * mountScale(profile);
  }
  const model = type === 'villager' ? villagerModel(entity.id) : unitModel(type, profile);
  const travel = cycle[model];
  return travel === undefined ? fallback : travel * humanScale(profile) * FORWARD_SCALE;
}
