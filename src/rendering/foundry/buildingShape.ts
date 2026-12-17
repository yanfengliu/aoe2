import type { ArchitectureStyle } from '../../game/simulation/architectureStyles';
import { architectureRoofGeometry } from '../voxel/aoeVoxelArchitecture';
import { isGateBuilding, isWallLineBuilding } from '../../game/simulation/gates';
import type { BuildingType, ProjectedEntityView } from '../../game/simulation/types';
import { castShadowParts } from '../voxel/aoeVoxelCastShadows';
import { makePart, type VoxelPart } from '../voxel/aoeVoxelRecipeTypes';
import { artwork, type ArtworkId } from './artwork';
import { constructionStage, siteModel } from './constructionStage';
import { buildingFamily, modelFor } from './modelSelection';

export type WallAxis = 'x' | 'z' | 'junction' | 'xz' | 'zx' | 'plain-x' | 'plain-z';

/** Connect only the projected wall line. The route grid has four directions,
 * so two diagonal blockers close a corner. A right angle already has a
 * connecting cell and should not grow a second connection across its elbow. */
export function wallJunctions(views: readonly ProjectedEntityView[]): Map<number, WallAxis> {
  const axes = new Map<number, WallAxis>();
  const cells = new Map<string, ProjectedEntityView>();
  const walls: ProjectedEntityView[] = [];
  for (const e of views) {
    if (e.layer !== 'building' || !isWallLineBuilding(e.entityType as BuildingType)) continue;
    cells.set(e.x + ',' + e.y, e);
    walls.push(e);
  }
  for (const { id, x, y, owner, entityType } of walls) {
    const has = (dx: number, dz: number) => cells.has(x + dx + ',' + (y + dz));
    const left = has(-1, 0);
    const right = has(1, 0);
    const up = has(0, -1);
    const down = has(0, 1);
    const across = left || right;
    const along = up || down;
    if (isGateBuilding(entityType as BuildingType)) {
      // A shared edge takes precedence over a touching corner. When
      // the door stands between diagonals, follow the more complete line.
      if (across || along) {
        axes.set(id, Number(up) + Number(down) > Number(left) + Number(right) ? 'z' : 'x');
      } else {
        const xz = Number(has(-1, -1)) + Number(has(1, 1));
        const zx = Number(has(-1, 1)) + Number(has(1, -1));
        axes.set(id, zx > xz ? 'zx' : xz ? 'xz' : 'x');
      }
      continue;
    }
    const xz = (!left && !up && has(-1, -1)) || (!right && !down && has(1, 1));
    const zx = (!left && !down && has(-1, 1)) || (!right && !up && has(1, -1));
    if (Number(across) + Number(along) + Number(xz) + Number(zx) > 1) {
      axes.set(id, 'junction');
      continue;
    }
    // Physical neighbours determine the join. Only suppress a badge
    // between two like panels belonging to the same player.
    const ownPanel = (step: number) => {
      const panel = cells.get((along ? x : x + step) + ',' + (along ? y + step : y));
      return panel?.entityType === 'stone-wall' && panel.owner === owner && panel.visualVariant !== 'construction';
    };
    if (entityType === 'stone-wall' && owner !== null && (x + y) % 3 !== 1 && ownPanel(-1) && ownPanel(1)) {
      axes.set(id, along ? 'plain-z' : 'plain-x');
    } else axes.set(id, xz ? 'xz' : zx ? 'zx' : along ? 'z' : 'x');
  }
  return axes;
}

/** Shared by the draw list and the picked outline. Never substitute a
 * finished piece for an open construction frame. */
export function wallModel(key: ArtworkId | undefined, axis?: WallAxis): ArtworkId | undefined {
  if (axis === 'xz' || axis === 'zx') {
    if (key === 'gate') return 'gateDiagonal';
    if (key === 'timberGate') return 'timberGateDiagonal';
  }
  if (key !== 'stoneWall' && key !== 'stockade') return key;
  if (axis === 'plain-x' || axis === 'plain-z') return 'stonePlain';
  if (axis === 'junction') return key === 'stoneWall' ? 'stonePier' : 'timberPier';
  if (axis === 'xz' || axis === 'zx') return key === 'stoneWall' ? 'stoneBend' : 'timberBend';
  return key;
}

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
  const corner = key === 'stonePier' || key === 'timberPier' || key === 'stoneBend' ||
    key === 'timberBend' || key === 'gateDiagonal' || key === 'timberGateDiagonal';
  const wall =
    corner ||
    key === 'stonePlain' ||
    key === 'stoneWall' ||
    key === 'stockade' ||
    key === 'timberGate' ||
    key === 'gate';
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

// The exact surface pass also sees the ladders and working deck.
// Keep the coarse selection and shade volumes below the current course.
function onSite(slabs: readonly number[][], height: number): number[][] {
  const parts: number[][] = [];
  for (const [x, y, z, w, h, d] of slabs) {
    const bottom = y - h / 2;
    const top = Math.min(height, y + h / 2);
    if (top > bottom) parts.push([x, (bottom + top) / 2, z, w, top - bottom, d]);
  }
  return parts;
}

export function buildingHull(
  e: ProjectedEntityView,
  identity: string,
  ground: number,
  axis?: WallAxis,
  shadow = true,
): VoxelPart[] | undefined {
  if (e.layer !== 'building' && e.entityType !== 'farm') return undefined;
  const key = wallModel(siteModel(e) ?? modelFor(e), axis);
  const hull = key && artwork[key].hull;
  if (!key || !hull) return undefined;
  const w = e.footprintWidth,
    d = e.footprintHeight;
  const x = e.x + w / 2,
    z = e.y + d / 2;
  const { sx, sy, sz, cross } = buildingScale(key, w, d, e.architecture, axis);
  const stage = constructionStage(e);
  const slabs = stage ? onSite(hull.slabs, artwork[key].size[1] * stage.course) : hull.slabs;
  const parts: VoxelPart[] = slabs.map(([cx, cy, cz, dx, dy, dz], i) =>
    makePart(
      e,
      identity,
      'hull-' + i,
      'matte',
      e.tint,
      x + (cross ? cz * sz : cx * sx),
      ground + cy * sy,
      z + (cross ? -cx * sx : cz * sz),
      cross ? dz * sz : dx * sx,
      dy * sy,
      cross ? dx * sx : dz * sz,
    ),
  );
  if (shadow) parts.push(...castShadowParts(e, identity, 'building-shadow', ground, parts));
  return parts;
}
