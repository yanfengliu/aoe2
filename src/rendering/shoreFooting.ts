// A fine-grid sample is inside its simulation tile. Adding the usual
// half-tile centre and a crowd offset can put a foot on the next tile.
// Only the presented position changes. Keep travel, orders and visibility
// on the original trajectory.
import type { ProjectedEntityView as View, ProjectedFrameView, UnitType } from '../game/simulation/types';
import { isWaterUnit } from '../game/simulation/unitDomain';
import { artwork } from './foundry/artwork';
import { modelFor } from './foundry/modelSelection';
import { halfTrack, vehicleScale } from './foundry/rolling';
import { unitVisualProfile } from './voxel/aoeVoxelUnitVisualProfiles';
import type { RamStance } from './displayedRam';

interface Foot {
  view: View;
  x: number;
  y: number;
}

export type ShoreFooting = (foot: Foot, seat?: RamStance) => void;

// Position within one tile. Reserve most of the bank for the path
// and bend only the outward portion of a crowd offset into the remaining
// space. Offsets away from water retain their full separation.
function pull(step: number, shift: number): number {
  const inset = Math.max(0, step - 0.31) * 0.875;
  const room = 0.49 - (step - inset);
  if (shift <= 0 || room >= 0.44) return inset;
  // A monotonic curve through (0, 0) and (maximum shift, room),
  // with slope one at zero so that a pair's hats stay distinct.
  return inset + shift - shift / (1 + shift * (1 / room - 1 / 0.44));
}

// The seam moves with the crowd shift, but the end of a segment is
// always the original step reaching one. The shifted step alone jumps
// at that point when a walker trails a neighbour through a turn.
function leaving(step: number, shift: number) {
  return Math.min(1, (1 - step) / (0.5 + shift));
}

function constrain(foot: Foot, blocked: (x: number, y: number, wet: boolean) => boolean): void {
  const { view } = foot;
  const x = Math.floor(view.x), y = Math.floor(view.y);
  const u = view.x - x, v = view.y - y;
  const dx = foot.x - view.x, dy = foot.y - view.y;
  if (u <= 0.31 && v <= 0.31 && dx <= 0 && dy <= 0) return;
  const wet = isWaterUnit(view.entityType as UnitType);
  const east = blocked(x + 1, y, wet);
  const south = blocked(x, y + 1, wet);
  const corner = blocked(x + 1, y + 1, wet);
  if (east) foot.x -= pull(u, dx) * (south || corner ? 1 : leaving(v, dy));
  if (south) foot.y -= pull(v, dy) * (east || corner ? 1 : leaving(u, dx));

  // A diagonal inlet between two open banks. Fully constrain the nearer
  // edge when both centred coordinates cross it. Release the other axis
  // as its original (unspaced) path reaches the next open tile.
  if (!east && !south && corner) {
    foot.x -= pull(u, dx) * Math.min(1, v / (0.5 - dy), (1 - u) / (1 - v));
    foot.y -= pull(v, dy) * Math.min(1, u / (0.5 - dx), (1 - v) / (1 - u));
  }
}

interface Cell {
  tile: View;
  wet?: boolean;
  seen: number;
}

function indexGround(terrain: readonly View[], width: number, height: number) {
  // Allocate by supplied cells only. A replay may give a sparse view.
  const tiles = new Map<number, Cell>();
  for (const tile of terrain) {
    if (tile.layer === 'terrain') tiles.set(tile.y * width + tile.x, { tile, seen: -1 });
  }
  let last: ProjectedFrameView | undefined;
  let version = 0;
  function blocked(x: number, y: number, water: boolean): boolean {
    if (x < 0 || x >= width || y < 0 || y >= height) return true;
    const cell = tiles.get(y * width + x);
    return cell?.seen === version && cell.wet !== water;
  }
  const place: ShoreFooting = (foot, seat) => {
    if (!seat) return constrain(foot, blocked);
    // A planted axle already has an absolute position. Test its tyre
    // contacts, not just the centre, and spend only the necessary inset.
    const key = modelFor(foot.view);
    const axles = key && artwork[key].axles;
    if (!key || !axles) return;
    const scale = vehicleScale(key, unitVisualProfile(foot.view.entityType as UnitType)!);
    const x = Math.floor(seat.fromX), y = Math.floor(seat.fromY);
    const { directionX: s, directionZ: c } = seat;
    for (const axle of axles) {
      for (let sign = -1; sign <= 1; sign += 2) {
        const across = axle.x + sign * halfTrack('cartAxle');
        const dx = (s * axle.z + c * across) * scale, dy = (c * axle.z - s * across) * scale;
        const u = Math.round(foot.x + dx), v = Math.round(foot.y + dy);
        if (!blocked(u, v, false)) continue;
        if (u !== x) foot.x = x + Math.sign(u - x) * .47 - dx;
        if (v !== y) foot.y = y + Math.sign(v - y) * .47 - dy;
      }
    }
  };
  function sample(frame: ProjectedFrameView): ShoreFooting {
    if (last !== frame) {
      version++;
      for (const cells of [frame.exploredCells, frame.visibleCells]) {
        for (const id of cells) {
          const cell = tiles.get(id);
          if (!cell || cell.seen === version) continue;
          cell.wet ??= cell.tile.entityType === 'water';
          cell.seen = version;
        }
      }
      last = frame;
    }
    return place;
  }
  return { terrain, width, height, sample };
}

export function createShoreFooting() {
  let ground: ReturnType<typeof indexGround> | undefined;
  return (terrain: readonly View[], frame?: ProjectedFrameView | null): ShoreFooting | undefined => {
    if (!frame) return undefined;
    const { mapWidth, mapHeight } = frame;
    if (ground?.terrain !== terrain || ground.width !== mapWidth || ground.height !== mapHeight) {
      ground = indexGround(terrain, mapWidth, mapHeight);
    }
    return ground.sample(frame);
  };
}
