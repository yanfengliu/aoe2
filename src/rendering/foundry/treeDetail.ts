import { quarryDetail, type QuarryDetail } from './quarry';
import type { ArtworkDetail, PackedArtwork } from './decodeArtwork';
import { ISO_TILE_HEIGHT, ISO_TILE_WIDTH } from '../isometricProjection';
import type { AoeVoxelCameraView } from '../voxel/aoeCameraSync';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../voxel/aoeVoxelGeometry';

// Four stable cohorts move from the outline to all sprays, then
// from sprays to full branches with individual petioles and veins.
const thresholds = [.83, .93, 1.03, 1.13, 1.46, 1.66, 1.86, 2.06];
function level(zoom: number): number {
  let count = 0;
  while (count < thresholds.length && zoom >= thresholds[count]) count++;
  return count / 4;
}

/** Snap an expanded isometric viewport outwards. The margin contains
 * overhanging branches and their shadows. A small pan inside the same
 * bounds costs no additional batch writes on paused frames. */
export class TreeDetail {
  private level = 0;
  private left = -Infinity;
  private right = Infinity;
  private top = -Infinity;
  private bottom = Infinity;

  update(view: AoeVoxelCameraView | number): boolean {
    const next = level(typeof view === 'number' ? view : view.zoom);
    let left = -Infinity, right = Infinity, top = -Infinity, bottom = Infinity;
    if (next && typeof view !== 'number') {
      const { x, y, z } = view.center;
      const u = x - z;
      const v = x + z - 2 * rise * y / ISO_TILE_HEIGHT;
      const w = view.width / (ISO_TILE_WIDTH * view.zoom) + 5;
      const h = view.height / (ISO_TILE_HEIGHT * view.zoom) + 10;
      left = Math.floor(u - w);
      right = Math.ceil(u + w);
      top = Math.floor(v - h);
      bottom = Math.ceil(v + h);
    }
    if (this.level === next && left === this.left && right === this.right
      && top === this.top && bottom === this.bottom) return false;
    this.level = next;
    this.left = left;
    this.right = right;
    this.top = top;
    this.bottom = bottom;
    return true;
  }

  forResource(model: PackedArtwork, x: number, y: number, z: number, seed: number, memory: boolean,
    density?: number, cut?: QuarryDetail['cut']): ArtworkDetail | undefined {
    if (model.canopy) return this.select(x, y, z, seed, memory, model.canopy[1]);
    if (memory || !model.close) return undefined;
    const close = this.select(x, y, z, seed, false, 0) === 'close';
    if (cut) return quarryDetail(cut, close);
    if (close) {
      if (model.close.berryCutoffs && density === 1) return 'oneBerry';
      if (model.close.berryCutoffs && density === 2) return 'twoBerries';
      return 'close';
    }
    return density && model.berryCutoffs?.[density - 1];
  }

  select(x: number, y: number, z: number, seed: number, memory: boolean, sprays: number): number | 'close' | undefined {
    const u = x - z, v = x + z - 2 * rise * y / ISO_TILE_HEIGHT;
    if (u < this.left || u > this.right || v < this.top || v > this.bottom) return undefined;
    if (this.level > 1 + seed) return memory ? sprays : 'close';
    return !memory && this.level > seed ? sprays : undefined;
  }
}
