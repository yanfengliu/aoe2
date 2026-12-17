import type { ArchitectureStyle } from '../../game/simulation/architectureStyles';
import { architectureRoofGeometry } from '../voxel/aoeVoxelArchitecture';
import { artwork, type ArtworkId } from './artwork';
import type { WallAxis } from './buildingShape';
import { buildingFamily } from './modelSelection';

const heights: Partial<Record<ArtworkId, number>> = {
  town: 4.32,
  keep: 4.17,
  // These ridges include different flagpoles and floor counts. Match
  // the occupied door heights rather than stretching them to one peak.
  cottage: 1.95,
  croft: 2.23,
  gable: 2.5,
  alpineHouse: 2.064,
  alpineCourt: 2.064,
  lagoonHouse: 2.55,
  lagoonCourt: 2.55,
  tower: 2.64,
  watch: 2.99,
  outpost: 2.08,
  gate: 1.66,
  gateDiagonal: 1.66,
  timberGate: 1.41,
  timberGateDiagonal: 1.41,
  stockade: 0.98,
  stoneWall: 1.08,
  stonePlain: 1.08,
  stonePier: 1.265,
  stoneBend: 1.08,
  timberPier: 1.144,
  timberBend: 0.98,
  fishTrap: 0.54,
  farm: 0.72,
  wonder: 4.86,
  mill: 2.51,
  university: 3.12,
  chapel: 2.9,
};

function cornerModel(key: ArtworkId) {
  return key === 'stonePier' || key === 'timberPier' || key === 'stoneBend' ||
    key === 'timberBend' || key === 'gateDiagonal' || key === 'timberGateDiagonal';
}

export function wallPiece(key: ArtworkId) {
  return cornerModel(key) || key === 'stonePlain' || key === 'stoneWall' || key === 'stockade' ||
    key === 'timberGate' || key === 'gate';
}

/** One transform for placement, rendering, roof fires and picking. */
export function buildingScale(
  key: ArtworkId,
  width: number,
  depth: number,
  style?: ArchitectureStyle,
  axis?: WallAxis,
) {
  const [w, h, d] = artwork[key].size;
  if (key === 'footings' || key === 'framing' || key === 'hoist') {
    // Match the lot, but cap the open frame so the workers remain legible on
    // the far side. A wall junction is still an ordinary plot during a build.
    const scale = Math.min(1, 0.56 + Math.min(width, depth) * 0.2);
    const height = h * scale;
    return { cross: false, height, sx: (width * 0.94) / w, sz: (depth * 0.94) / d, sy: scale };
  }
  const corner = cornerModel(key);
  const wall = wallPiece(key);
  const cross = wall && (depth > width || axis === 'z' || axis === 'zx' || axis === 'plain-z');
  const footprint = Math.max(width, depth);
  const fit = (footprint / Math.max(w, d)) * (wall ? 1 : 0.96);
  const height =
    (heights[key] ?? heights[buildingFamily(key)] ?? Math.min(3.05, h * fit)) *
    (1 + (architectureRoofGeometry(style).heightScale - 1) * (wall ? 0 : 0.32));
  return {
    cross,
    height,
    sx: wall ? footprint / w : fit,
    sz: corner ? 1 / d : wall ? Math.min(1, Math.min(depth, width) / d) : fit,
    sy: height / h,
  };
}
