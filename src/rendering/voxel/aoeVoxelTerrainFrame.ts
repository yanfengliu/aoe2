// Keep visible terrain detail across frames and cache the index while
// the projection shares the same cells. Textures belong to AoeDeGround.
import type { ProjectedEntityView, ProjectedFrameView } from '../../game/simulation/types';
import { shadeAtShroud, shroudBoundary } from './aoeDeGroundDecor';
import type { Occupied } from './projectedPlots';
import { sameView } from './aoeVoxelView';
import { compareParts, type VoxelPart } from './aoeVoxelRecipeTypes';
import { createTerrainDetailParts, terrainDetailForCell } from './aoeVoxelTerrain';

function sameObjects(a: readonly unknown[], b: readonly unknown[]): boolean {
  // The same array is the usual case: the render state hands on one terrain array until a cell changes.
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return false;
  return true;
}

function sameViews(a: readonly ProjectedEntityView[], b: readonly ProjectedEntityView[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (!sameView(a[index]!, b[index]!)) return false;
  return true;
}

/** A normal map has a unique cell at each integer position. For irregular caller-supplied lists the old
 *  filter and full recipe retain their handling of duplicate, out-of-range or invalid coordinates. */
function indexCells(terrain: readonly ProjectedEntityView[], width: number): Map<number, number> | null {
  if (!Number.isSafeInteger(width) || width <= 0) return null;
  const cells = new Map<number, number>();
  for (let i = 0; i < terrain.length; i += 1) {
    const cell = terrain[i]!;
    const index = cell.y * width + cell.x;
    if (cell.layer !== 'terrain' || cell.x < 0 || cell.x >= width || cell.y < 0
      || !Number.isSafeInteger(cell.x) || !Number.isSafeInteger(cell.y)
      || !Number.isSafeInteger(index) || cells.has(index)) return null;
    cells.set(index, i);
  }
  return cells;
}

interface CellDetail {
  readonly view: ProjectedEntityView;
  readonly mask: number;
  readonly covered: boolean;
  readonly parts: readonly VoxelPart[];
}

export class AoeVoxelTerrainFrame {
  private index: { width: number; cells: Map<number, number> | null } | null = null;
  private decor = new Map<number, CellDetail>();
  private detail: {
    readonly frame: ProjectedFrameView | null;
    readonly terrain: readonly ProjectedEntityView[];
    readonly occupied: Occupied | undefined;
    readonly sight: readonly number[] | undefined;
    readonly explored: readonly number[] | undefined;
    readonly height: number | undefined;
    readonly visible: readonly ProjectedEntityView[];
    readonly boundary: ReturnType<typeof shroudBoundary> | null;
    readonly parts: readonly VoxelPart[];
  } | null = null;
  private detailVersionValue = 0;

  constructor(private readonly options: { fadeAtShroud?: boolean } = {}) {}

  /** Exact cells used for visible water effects in the most recent snapshot. */
  get visibleTiles(): readonly ProjectedEntityView[] | undefined {
    return this.detail?.visible;
  }

  get unknownTile(): ((x: number, z: number) => boolean) | undefined {
    return this.detail?.boundary?.unknown;
  }

  /** Changes whenever `detailParts` hands back different parts. */
  get detailVersion(): number {
    return this.detailVersionValue;
  }

  reset(): void {
    this.detail = null;
    this.index = null;
    this.decor.clear();
    this.detailVersionValue += 1;
  }

  /** The land decor of the cells the player can see now (every cell when there is no fog). */
  detailParts(
    terrain: readonly ProjectedEntityView[],
    frame: ProjectedFrameView | null,
    occupied?: Occupied,
  ): readonly VoxelPart[] {
    const kept = this.detail;
    const sameTerrain = kept && sameObjects(kept.terrain, terrain);
    const samePlots = kept?.occupied === occupied;
    const rim = this.options.fadeAtShroud ? frame : null;
    const sameEdge = !rim ? kept?.explored === undefined
      : !!kept?.explored && rim.mapHeight === kept.height && rim.mapWidth === this.index?.width
        && (rim === kept.frame || sameObjects(rim.exploredCells, kept.explored));
    if (sameTerrain && samePlots && sameEdge && frame && kept.sight
      && (frame === kept.frame || (frame.mapWidth === this.index?.width
        && sameObjects(frame.visibleCells, kept.sight)))) {
      if (frame !== kept.frame || terrain !== kept.terrain) this.detail = { ...kept, frame, terrain };
      return kept.parts;
    }

    const width = frame?.mapWidth ?? 0;
    const index = sameTerrain && this.index?.width === width ? this.index : { width, cells: indexCells(terrain, width) };
    const visible = this.visibleTerrain(terrain, frame, index.cells);
    // A sparse caller can reveal a neighbour with no terrain row of its own.
    // Its sight still changes the light, even if visible views are identical.
    const sameSight = !rim || (kept?.sight && sameObjects(rim.visibleCells, kept.sight));
    const unchanged = kept && sameEdge && sameSight && sameViews(kept.visible, visible);
    const boundary = unchanged ? kept.boundary : rim && index.cells ? shroudBoundary(rim, terrain.length) : null;
    const parts = unchanged && samePlots ? kept.parts : index.cells
      ? this.visibleDetail(visible, width, boundary, occupied)
      : createTerrainDetailParts(visible, occupied);
    if (!index.cells) this.decor.clear();
    this.index = index;
    // The caller can reuse a mutable sight list in a new frame.
    this.detail = {
      frame, terrain, occupied, sight: frame?.visibleCells.slice(), explored: rim?.exploredCells.slice(),
      height: rim?.mapHeight, boundary, visible: unchanged ? kept.visible : visible, parts,
    };
    if (parts !== kept?.parts) this.detailVersionValue += 1;
    return parts;
  }

  private visibleTerrain(
    terrain: readonly ProjectedEntityView[],
    frame: ProjectedFrameView | null,
    cells: Map<number, number> | null,
  ): readonly ProjectedEntityView[] {
    if (!frame) return terrain;
    const seen = new Set(frame.visibleCells);
    if (!cells) return terrain.filter((entity) => seen.has(Math.floor(entity.y) * frame.mapWidth + Math.floor(entity.x)));
    // Preserve the terrain list's order regardless of the order in which allies share sight.
    const positions: number[] = [];
    for (const key of seen) {
      const index = cells.get(key);
      if (index !== undefined) positions.push(index);
    }
    return positions.sort((a, b) => a - b).map((i) => terrain[i]!);
  }

  private visibleDetail(
    visible: readonly ProjectedEntityView[], width: number,
    boundary: ReturnType<typeof shroudBoundary> | null,
    occupied: Occupied | undefined,
  ): readonly VoxelPart[] {
    const previous = this.decor;
    const added: VoxelPart[] = [];
    const next = new Map<number, CellDetail>();
    for (const cell of visible) {
      const key = cell.y * width + cell.x;
      const covered = occupied?.(cell.x, cell.y) ?? false;
      const mask = boundary?.maskAt(cell.x, cell.y) ?? 0;
      const kept = previous.get(key);
      const entry = kept && kept.covered === covered && kept.mask === mask && sameView(kept.view, cell) ? kept
        : { view: cell, covered, mask, parts: shadeAtShroud(terrainDetailForCell(cell, covered), cell.x, cell.y, mask) };
      next.set(key, entry);
      if (entry !== kept) added.push(...entry.parts);
    }
    this.decor = next;
    if (!this.detail || previous.size === 0) return added.sort(compareParts);

    // A change at the edge of sight leaves almost every part in place. Retain that sorted prefix
    // so the sort only needs to merge the new parts into it.
    const removed = new Set<VoxelPart>();
    for (const [key, entry] of previous) {
      if (next.get(key) === entry) continue;
      for (const part of entry.parts) removed.add(part);
    }
    const retained = removed.size ? this.detail.parts.filter((part) => !removed.has(part)) : this.detail.parts;
    return added.length ? retained.concat(added).sort(compareParts) : retained;
  }
}
