// Each new projection describes a complete map, not a stream of edits. Compare its effective kind, dirt and
// fog with the previous textures. This handles disappearing buildings, a seek back to older fog or a change
// of player exactly like an ordinary tick, without a running history of footprints or visibility.
// Between ticks the renderer can skip the map entirely. The remembered terrain array is immutable by the
// projectedEntityLists contract. Fog and building footprints are checked by value, plain lists reread in full.
import { knownProjectedEntityLists } from '../../game/simulation/projectedEntityLists';
import type { ProjectedEntityView, ProjectedFrameView } from '../../game/simulation/types';
import {
  DE_GROUND_KIND_CODE, groundCellIndex, knownTerrainCode, markBuildingDirt, packDeGround, writeGroundKind, type DeGroundData,
} from './aoeDeGroundData';

/** The views the ground is packed from, in list order, as `head` followed by `tail`. */
interface GroundSources {
  readonly head: readonly ProjectedEntityView[];
  readonly tail: readonly ProjectedEntityView[];
  readonly split: boolean;
}

function groundSources(entities: readonly ProjectedEntityView[]): GroundSources {
  const lists = knownProjectedEntityLists(entities);
  if (lists) return { split: true, head: lists.terrain, tail: lists.others.filter((entity) => entity.layer === 'building') };
  return { split: false, head: entities.filter((entity) => entity.layer === 'terrain' || entity.layer === 'building'), tail: [] };
}

/** Whether two source lists hold the same views in the same order, however each is cut into head and tail. */
function sameGroundSources(a: GroundSources, b: GroundSources): boolean {
  const length = a.head.length + a.tail.length;
  if (length !== b.head.length + b.tail.length) return false;
  // The usual case: one terrain array for both, so only the few buildings after it are compared.
  const from = a.head === b.head ? a.head.length : 0;
  for (let index = from; index < length; index += 1) {
    const left = index < a.head.length ? a.head[index] : a.tail[index - a.head.length];
    const right = index < b.head.length ? b.head[index] : b.tail[index - b.head.length];
    if (left !== right) return false;
  }
  return true;
}

interface PreviousGround {
  readonly frame: ProjectedFrameView;
  readonly visible: number[];
  readonly explored: number[];
  readonly plots: number[];
  readonly exploredGround: number;
  readonly sources: GroundSources;
  readonly data: DeGroundData;
}

function sameCells(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function footprints(buildings: readonly ProjectedEntityView[], frame: ProjectedFrameView): number[] {
  const plots: number[] = [buildings.length];
  for (const b of buildings) plots.push(b.x, b.y, b.footprintWidth, b.footprintHeight);
  if (frame.recentBuildingLosses?.length) {
    plots.push(frame.tick, frame.recentBuildingLosses.length);
    for (const { building: b, tick, settlingTicks = 0 } of frame.recentBuildingLosses) {
      plots.push(tick - Math.floor(settlingTicks), b.x, b.y, b.footprintWidth, b.footprintHeight);
    }
  }
  return plots;
}

const EXPLORED = 1;
const VISIBLE = 2;
const WATER = 4;

/** Scratch inputs are cleared before every comparison. A failed pack never changes a previously returned image. */
export class KeptDeGroundPacking {
  private kept: PreviousGround | null = null;
  private fog = new Uint8Array(0);
  private kinds = new Uint8Array(0);
  private dirt = new Uint8Array(0);
  private writes = 0;

  /** Number of cells encoded by the last call. A change in both textures still counts once. */
  get packedCells(): number { return this.writes; }

  private patch(
    sources: GroundSources, frame: ProjectedFrameView, exploredGround: number, previous: DeGroundData,
  ): DeGroundData {
    const { width, height } = previous;
    const count = width * height;
    if (this.fog.length !== count) {
      this.fog = new Uint8Array(count);
      this.kinds = new Uint8Array(count);
      this.dirt = new Uint8Array(count);
    }
    const { fog, kinds, dirt } = this;
    fog.fill(0);
    kinds.fill(0);
    dirt.fill(0);
    for (const i of frame.exploredCells) fog[i] = EXPLORED;
    for (const i of frame.visibleCells) fog[i] |= VISIBLE;
    const known = (i: number) => (fog[i]! & EXPLORED) !== 0;
    for (const tile of sources.head) {
      if (tile.layer !== 'terrain') continue;
      const i = groundCellIndex(tile, width, height);
      if (!known(i)) continue;
      const kind = knownTerrainCode(tile);
      kinds[i] = kind;
      if (kind === DE_GROUND_KIND_CODE.water) fog[i] |= WATER;
    }
    const mark = (x: number, y: number, amount: number) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const i = y * width + x;
      if (kinds[i] && kinds[i] !== DE_GROUND_KIND_CODE.water && amount > dirt[i]!) dirt[i] = amount;
    };
    markBuildingDirt(sources.split ? sources.tail : sources.head, width, height, known, i => kinds[i]!, mark, frame);

    // Copy a texture only at its first changed cell. The ground mesh holds its own copy and may still be
    // displaying any earlier result if a bridge replacement was rolled back.
    let { cells, fields } = previous;
    const dark = Math.round(exploredGround * 255);
    for (let i = 0, offset = 0; i < count; i++, offset += 4) {
      const kind = kinds[i]!;
      const amount = dirt[i]!;
      const level = fog[i]! & VISIBLE ? 255 : dark;
      const water = fog[i]! & WATER ? 255 : 0;
      const knownByte = kind ? 255 : 0;
      const surfaceChanged = cells[offset] !== kind || cells[offset + 1] !== amount;
      const fieldChanged = fields[offset] !== level || fields[offset + 1] !== knownByte
        || fields[offset + 2] !== amount || fields[offset + 3] !== water;
      if (!surfaceChanged && !fieldChanged) continue;
      this.writes++;
      if (surfaceChanged) {
        if (cells === previous.cells) cells = previous.cells.slice();
        writeGroundKind(cells, offset, kind);
        cells[offset + 1] = amount;
      }
      if (fieldChanged) {
        if (fields === previous.fields) fields = previous.fields.slice();
        fields[offset] = level;
        fields[offset + 1] = knownByte;
        fields[offset + 2] = amount;
        fields[offset + 3] = water;
      }
    }
    return { width, height, cells, fields };
  }

  pack(entities: readonly ProjectedEntityView[], frame: ProjectedFrameView | null, exploredGround: number): DeGroundData {
    this.writes = 0;
    const kept = this.kept;
    if (!frame || !kept || kept.data.width !== frame.mapWidth || kept.data.height !== frame.mapHeight
      || !Number.isFinite(exploredGround) || exploredGround < 0 || exploredGround > 1) {
      const data = packDeGround(entities, frame, exploredGround);
      this.writes = data.width * data.height;
      if (frame) this.remember(frame, exploredGround, groundSources(entities), data);
      else this.kept = null;
      return data;
    }
    const sources = groundSources(entities);
    const repeated = kept.frame === frame && kept.exploredGround === exploredGround
      && sameGroundSources(kept.sources, sources);
    if (repeated && kept.sources.head === sources.head
      && sameCells(kept.visible, frame.visibleCells) && sameCells(kept.explored, frame.exploredCells)
      && sameCells(kept.plots, footprints(sources.tail, frame))) return kept.data;

    const data = this.patch(sources, frame, exploredGround, kept.data);
    const result = repeated && !this.writes ? kept.data : data;
    this.remember(frame, exploredGround, sources, result);
    return result;
  }

  private remember(
    frame: ProjectedFrameView, exploredGround: number, sources: GroundSources, data: DeGroundData,
  ): void {
    this.kept = {
      frame, data, sources, exploredGround, visible: frame.visibleCells.slice(), explored: frame.exploredCells.slice(),
      plots: footprints(sources.tail, frame),
    };
  }
}
