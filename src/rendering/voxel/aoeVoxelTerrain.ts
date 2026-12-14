import type { ProjectedEntityView, TerrainKind } from '../../game/simulation/types';
import { compareParts, type VoxelPart } from './aoeVoxelRecipeTypes';
import type { Occupied } from './projectedPlots';
import { landDecorParts } from './aoeVoxelTerrainDecor';

const MAX_TERRAIN_LEVELS = 64;

function requireCoordinate(name: string, value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Terrain ${name} must be a safe integer.`);
  return value;
}

export function elevationOf(entity: ProjectedEntityView): number {
  const elevation = entity.elevation ?? 0;
  if (!Number.isSafeInteger(elevation) || elevation < 0 || elevation >= MAX_TERRAIN_LEVELS) {
    throw new RangeError(
      `Projected elevation must be an integer from 0 to ${String(MAX_TERRAIN_LEVELS - 1)}.`,
    );
  }
  return elevation;
}

export function createTerrainDetailParts(
  entities: readonly ProjectedEntityView[],
  occupied?: Occupied,
): VoxelPart[] {
  const parts: VoxelPart[] = [];
  const cells = entities
    .filter((entity) => entity.layer === 'terrain')
    .sort((a, b) => a.y - b.y || a.x - b.x);
  for (const entity of cells) {
    parts.push(...terrainDetailForCell(entity, occupied?.(entity.x, entity.y)));
  }
  return parts.sort(compareParts);
}

/** Shared by the complete recipe and the moving fog edge. */
export function terrainDetailForCell(entity: ProjectedEntityView, covered = false): VoxelPart[] {
  elevationOf(entity);
  const x = requireCoordinate('x', entity.x);
  const z = requireCoordinate('y', entity.y);
  const identity = `terrain:${String(x)}:${String(z)}`;
  const kind = entity.entityType as TerrainKind;
  // The ground shades the continuous wave field at displayed time.
  return covered || kind === 'water' ? [] : landDecorParts(entity, identity, kind, x, z);
}
