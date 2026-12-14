import { HUMAN_PLAYER_ID } from '../../game/simulation/prototypeScenario';
import type { ModelSurfaces } from '../foundry/ModelSurfaces';
import { snapshotView } from './aoeVoxelView';
import { hitLayer } from '../../input/entityHitTest';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { ISO_TILE_HEIGHT, ISO_TILE_WIDTH } from '../isometricProjection';
import {
  VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT,
  pointInConvexPolygon,
  staticVoxelPartsForEntity,
  voxelPartIsoPolygon,
  voxelPartIsoPolygonAtTime,
  type VoxelIsoPoint,
} from './aoeVoxelGeometry';
import type { VoxelPart } from './aoeVoxelRecipeTypes';

export type VoxelHitPurpose = 'selection' | 'command';

interface IndexedHit {
  readonly entity: ProjectedEntityView;
  readonly index: number;
  readonly height?: number;
}

export interface PreparedVoxelHitEntity {
  readonly entity: ProjectedEntityView;
  readonly parts: readonly VoxelPart[];
}

export interface PreparedVoxelHitState {
  readonly epoch: string;
  readonly revision: number;
  readonly entities: readonly PreparedVoxelHitEntity[];
}

function ownerPriority(entity: ProjectedEntityView): number {
  if (entity.owner === HUMAN_PLAYER_ID) return 0;
  if (entity.owner === null) return 2;
  return 1;
}

export function voxelEntityHitRegions(entity: ProjectedEntityView): Array<{
  readonly key: string;
  readonly polygon: readonly VoxelIsoPoint[];
}> {
  if (entity.isMemory || entity.kind === 'tile') return [];
  return staticVoxelPartsForEntity(entity, `hit:${String(entity.id)}`)
    .filter((part) => part.surface !== 'shadow' && part.surface !== 'memory')
    .map((part) => ({ key: part.key, polygon: voxelPartIsoPolygon(part) }));
}

export function prepareVoxelHitEntity(
  entity: ProjectedEntityView,
  parts: readonly VoxelPart[],
): PreparedVoxelHitEntity {
  return {
    entity: snapshotView(entity),
    parts: parts
      .filter((part) => part.surface !== 'shadow' && part.surface !== 'memory')
      .map((part) => ({
        ...part,
        ...(part.animation ? {
          animation: {
            ...part.animation,
            translationAmplitude: { ...part.animation.translationAmplitude },
            rotationAmplitude: { ...part.animation.rotationAmplitude },
            scaleAmplitude: { ...part.animation.scaleAmplitude },
          },
        } : {}),
      })),
  };
}

export function preparedVoxelEntityHitRegions(
  prepared: PreparedVoxelHitEntity,
  nowMs: number,
): Array<{ readonly key: string; readonly polygon: readonly VoxelIsoPoint[] }> {
  if (prepared.entity.isMemory || prepared.entity.kind === 'tile') return [];
  return prepared.parts.map((part) => ({
    key: part.key,
    polygon: voxelPartIsoPolygonAtTime(part, nowMs),
  }));
}

function orderedHits(hits: IndexedHit[], purpose: VoxelHitPurpose): ProjectedEntityView[] {
  return hits
    .sort((left, right) => {
      const layer = hitLayer(right.entity) - hitLayer(left.entity);
      if (layer !== 0) return layer;
      if (purpose === 'selection') {
        const owner = ownerPriority(left.entity) - ownerPriority(right.entity);
        if (owner !== 0) return owner;
      }
      if (left.height !== undefined && right.height !== undefined && left.height !== right.height) {
        return right.height - left.height;
      }
      const depth = (right.entity.x + right.entity.y) - (left.entity.x + left.entity.y);
      return depth || right.index - left.index;
    })
    .map(({ entity }) => entity);
}

export function findVoxelEntitiesAtIsoPoint(
  entities: readonly ProjectedEntityView[],
  isoX: number,
  isoY: number,
  purpose: VoxelHitPurpose,
): ProjectedEntityView[] {
  const point = { x: isoX, y: isoY };
  return orderedHits(entities
    .map((entity, index): IndexedHit => ({ entity, index }))
    .filter(({ entity }) => voxelEntityHitRegions(entity)
      .some(({ polygon }) => pointInConvexPolygon(point, polygon))), purpose);
}

// A rotated local corner never extends beyond the sum of its half-axes.
// Reject distant parts before allocating eight corners and sorting a hull.
// Keep the exact polygon for every possible hit, including sheared prisms.
function mayContain(part: VoxelPart, x: number, y: number): boolean {
  if (part.groundAxes) return true;
  let radius = (part.width + part.height + part.depth) * .5;
  if (part.animation) {
    const s = part.animation.scaleAmplitude;
    const t = part.animation.translationAmplitude;
    // Ambient rotations are applied before nonuniform scale. A scaled local
    // corner lies inside a sphere of radius sqrt(3)/2 before that scale.
    radius *= Math.sqrt(3) * (1 + Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)));
    radius += Math.max(Math.abs(t.x), Math.abs(t.y), Math.abs(t.z));
  }
  const cx = (part.centerX - part.centerZ) * ISO_TILE_WIDTH / 2;
  if (Math.abs(x - cx) > radius * ISO_TILE_WIDTH + 1e-5) return false;
  const cy = (part.centerX + part.centerZ) * ISO_TILE_HEIGHT / 2 - part.centerY * VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT;
  return Math.abs(y - cy) <= radius * (ISO_TILE_HEIGHT + VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT) + 1e-5;
}

export function findPreparedVoxelEntitiesAtIsoPoint(
  prepared: readonly PreparedVoxelHitEntity[],
  isoX: number,
  isoY: number,
  purpose: VoxelHitPurpose,
  nowMs: number,
  models?: ModelSurfaces,
  selectionPixel = 0,
): ProjectedEntityView[] {
  const point = { x: isoX, y: isoY };
  const hits: IndexedHit[] = [];
  for (let index = 0; index < prepared.length; index++) {
    const { entity, parts } = prepared[index];
    if (entity.isMemory || entity.kind === 'tile') continue;
    const height = models?.height(index, entity, isoX, isoY);
    if (height !== undefined) {
      if (height !== null) hits.push({ entity, index, height });
      continue;
    }
    for (const part of parts) {
      if (!mayContain(part, isoX, isoY)) continue;
      if (pointInConvexPolygon(point, voxelPartIsoPolygonAtTime(part, nowMs))) {
        hits.push({ entity, index });
        break;
      }
    }
  }
  // A 1 px gap between boots can swallow the click at the unit's anchor.
  // When the center touched nothing, sample the four adjacent screen pixels
  // on the submitted unit faces. Never outrank a direct hit or snap an order.
  if (!hits.length && purpose === 'selection' && models && selectionPixel > 0) {
    for (let index = 0; index < prepared.length; index++) {
      const { entity } = prepared[index];
      if (entity.kind !== 'unit' || entity.isMemory) continue;
      const height = models.height(index, entity, isoX + selectionPixel, isoY)
        ?? models.height(index, entity, isoX - selectionPixel, isoY)
        ?? models.height(index, entity, isoX, isoY + selectionPixel)
        ?? models.height(index, entity, isoX, isoY - selectionPixel);
      if (height != null) hits.push({ entity, index, height });
    }
  }
  return orderedHits(hits, purpose);
}
