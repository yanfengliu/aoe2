import { Matrix4, Vector3 } from 'three';
import type { ArchitectureStyle } from '../../game/simulation/architectureStyles';
import { architectureRoofTint } from '../voxel/aoeVoxelArchitecture';
import { mixTint, VOXEL_COLORS } from '../voxel/aoeVoxelRecipeTypes';
import { artwork, type ArtworkId } from './artwork';
import { fixedBuildingView } from './buildingFaces';
import { buildingScale, type WallAxis } from './buildingShape';
import type { ArtworkDetail } from './decodeArtwork';
import { standing } from './constructionStage';
import { setWindmillRotor } from './windshaft';
import { addHearth } from './hearth';
import { addFire, type RoofEffects } from './fire';
import type { ModelBatch } from './ModelBatch';
import type { WaterReflections } from './WaterReflections';

const scale = new Vector3();
const matrix = new Matrix4();
const rotor = new Matrix4();

// WorldModels reuses this record for a live building. Ghosts and the
// placement preview can leave out the effects and close detail.
export interface BuildingAppearance {
  camera?: 'isometric';
  fires: number;
  hearth?: boolean;
  axis?: WallAxis;
  effects: RoofEffects;
  reflections?: WaterReflections;
  detail?: ArtworkDetail;
}

export function placeBuilding(
  batch: ModelBatch,
  key: ArtworkId,
  x: number,
  z: number,
  width: number,
  depth: number,
  ground: number,
  dye: number,
  time: number,
  style?: ArchitectureStyle,
  light = 1,
  appearance?: BuildingAppearance,
): number {
  const { sx, sy, sz, cross } = buildingScale(key, width, depth, style, appearance?.axis);
  const tint =
    style && style !== 'western-european'
      ? mixTint(architectureRoofTint(style, VOXEL_COLORS.roofTile), dye, 0.77)
      : dye;
  const m = matrix
    .makeRotationY(cross ? Math.PI / 2 : 0)
    .scale(scale.set(sx, sy, sz))
    .setPosition(x, ground, z);
  const fixed = appearance?.camera === 'isometric' && fixedBuildingView(cross, sx, sy, sz);
  batch.put(key, m, tint, light, appearance?.detail, fixed ? 'isometric' : undefined, appearance?.fires);
  const stage = typeof appearance?.detail === 'object' && 'course' in appearance.detail ? appearance.detail : undefined;
  appearance?.reflections?.put(key, m, tint, light, stage);
  const sources = appearance?.fires ? batch.fireSources() : undefined;
  if (key === 'mill' && standing(stage)) {
    setWindmillRotor(rotor, m, -time * 0.000432, artwork.mill, artwork.sails);
    batch.put('sails', rotor, tint, light);
  }
  if (!appearance?.fires) {
    if (appearance?.hearth) addHearth(appearance.effects.smoke, key, m, time);
    return 0;
  }
  const size = Math.min(0.95, Math.max(0.46, Math.max(width, depth) * 0.273));
  return addFire(appearance.effects, key, m, time, appearance.fires, size, sources);
}
