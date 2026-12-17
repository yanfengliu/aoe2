import { isGateBuilding, isWallLineBuilding } from '../../game/simulation/gates';
import type { BuildingType, ProjectedEntityView } from '../../game/simulation/types';
import { castShadowParts } from '../voxel/aoeVoxelCastShadows';
import { makePart, type VoxelPart } from '../voxel/aoeVoxelRecipeTypes';
import { artwork, type ArtworkId } from './artwork';
import { brokenSlabs } from './buildingMesh';
import { buildingScale } from './buildingScale';
import { buildingCondition, siteModel } from './constructionStage';
import { builtSurface } from './dressedBuilding';
import { modelFor } from './modelSelection';

export { buildingScale };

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
  const stage = buildingCondition(e);
  let slabs = hull.slabs;
  if (shadow && stage?.damage && builtSurface(key)) slabs = brokenSlabs(key, stage);
  else if (stage && stage.course < 1) slabs = onSite(slabs, artwork[key].size[1] * stage.course);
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
