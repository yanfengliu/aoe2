// In-flight models use the recorded trajectory and the display clock.
// Damage and the tick of impact belong to the simulation.
import type { ProjectedFrameView, ProjectedProjectileView } from '../../game/simulation/types';
import type { VoxelOverlayEntity } from './aoeVoxelOverlayParts';
import { hash01, type VoxelPart } from './aoeVoxelRecipeTypes';

/** Peak height of the flight arc, in tiles, for a full-length shot. */
const ARC_PEAK = 0.55;

/** Height the shot leaves from and returns to — roughly chest height. */
const MUZZLE_HEIGHT = 0.42;

interface ProjectileLook {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly tint: number;
  /** Multiplies the arc: heavy ordnance lobs, arrows flatten out. */
  readonly arc: number;
}

const LOOKS: Record<ProjectedProjectileView['visual'], ProjectileLook> = {
  // The whole arrow fits this box. The shaft spans a fifth of its width.
  arrow: { width: 0.095, height: 0.095, depth: 0.68, tint: 0xffffff, arc: 0.65 },
  // A scorpion bolt: heavier and longer than an arrow.
  bolt: { width: 0.128, height: 0.128, depth: 0.735, tint: 0xffffff, arc: 0.45 },
  // Mangonel stone.
  stone: { width: 0.235, height: 0.235, depth: 0.235, tint: 0xffffff, arc: 1.3 },
  // Trebuchet boulder: the biggest thing in the air, on the highest arc.
  boulder: { width: 0.33, height: 0.33, depth: 0.33, tint: 0xffffff, arc: 1.75 },
  // Cannonball: small, dark iron, and nearly flat — it is fast.
  cannonball: { width: 0.15, height: 0.15, depth: 0.15, tint: 0x4b545e, arc: 0.3 },
};

function progressOf(shot: ProjectedProjectileView, tick: number): number {
  const span = shot.impactTick - shot.launchTick;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (tick - shot.launchTick) / span));
}

type Source = Pick<VoxelOverlayEntity, 'entity' | 'visualTop'>;
type Shot = ProjectedProjectileView;

function sameVolley(a: Shot, b: Shot): boolean {
  return b.fromBuilding === true && b.visual === 'arrow'
    && a.launchTick === b.launchTick && a.impactTick === b.impactTick
    && a.originX === b.originX && a.originY === b.originY
    && a.aimX === b.aimX && a.aimY === b.aimY;
}

// Building shots record the occupied rectangle's top-left cell. Use the
// visible wall nearest the aim instead. Two banks of ports fit a full crew.
function launch(shot: Shot, source: Source, index: number, count: number) {
  const { footprintWidth: width, footprintHeight: height } = source.entity;
  const x = shot.originX + (width - 1) * .5;
  const z = shot.originY + (height - 1) * .5;
  const length = Math.hypot(shot.aimX - x, shot.aimY - z) || 1;
  const dx = (shot.aimX - x) / length;
  const dz = (shot.aimY - z) / length;
  const size = Math.min(width, height);
  const front = size * .32;
  const columns = Math.min(count, 5);
  const row = Math.floor(index / columns);
  const rank = index % columns;
  const across = Math.min(columns, count - row * columns);
  const side = (rank - (across - 1) / 2 + .25 * row) * Math.min(.5, size * .18, length * .13);
  const sill = Math.max(1.7, Math.min(3, source.visualTop * .69));
  return {
    x: x + dx * front - dz * side,
    z: z + dz * front + dx * side,
    drop: sill - MUZZLE_HEIGHT + .45 * row,
    // Stagger adjacent shafts by a fraction of a tick in mid-flight.
    // The offset vanishes at launch and impact, and stays fixed per port.
    stagger: count === 1 ? 0 : ((index * 3) % 7 - 3) * .09,
  };
}

export function createProjectileParts(
  frame: ProjectedFrameView | null, alpha = 0, entities: readonly Source[] = [],
): VoxelPart[] {
  if (!frame || frame.projectiles.length === 0) return [];
  const parts: VoxelPart[] = [];
  const fraction = Math.max(0, Math.min(1, alpha));
  let origin: Source | undefined;
  let first = 0;
  let end = 0;
  const shots = frame.projectiles;
  for (const [index, shot] of shots.entries()) {
    // A building fires its volley in one loop. Projection retains ID order
    // and shows or hides all the coincident shots at once.
    if (index >= end) {
      first = index;
      end = first + 1;
      origin = undefined;
      if (shot.fromBuilding && shot.visual === 'arrow') {
        while (end < shots.length && sameVolley(shot, shots[end]!)) end++;
        origin = entities.find(({ entity }) => entity.kind === 'building' && !entity.isMemory
          && entity.x === shot.originX && entity.y === shot.originY);
      }
    }
    const port = origin && launch(shot, origin, index - first, end - first);
    const sx = port?.x ?? shot.originX;
    const sz = port?.z ?? shot.originY;
    const dx = shot.aimX - sx;
    const dz = shot.aimY - sz;
    const look = LOOKS[shot.visual];
    const distance = Math.hypot(dx, dz);
    const peak = ARC_PEAK * look.arc * Math.min(1, distance / 6);
    const drop = port?.drop ?? (shot.fromBuilding ? 1.85 : 0);
    const tick = progressOf(shot, frame.tick);
    const time = fraction ? progressOf(shot, frame.tick + fraction) : tick;
    const p = time + (port?.stagger ?? 0) * time * (1 - time);
    const x = sx + dx * p;
    const z = sz + dz * p;
    // Projection already checked the recorded position this tick. Check
    // both its sub-tick path and any tile reached by a visible firing port.
    if (time !== tick || port) {
      const cell = (a: number, b: number) => Math.floor(b) * frame.mapWidth + Math.floor(a);
      const recorded = (t: number) => cell(
        shot.originX + (shot.aimX - shot.originX) * t,
        shot.originY + (shot.aimY - shot.originY) * t,
      );
      const visible = (key: number) => key === recorded(tick) || frame.visibleCells.includes(key);
      if (!visible(recorded(time)) || (port && !visible(cell(x, z)))) continue;
    }
    const slope = 4 * peak * (1 - 2 * p) - drop;
    const part: VoxelPart = {
      key: 'ui:projectile:' + shot.id,
      surface: shot.visual, tint: look.tint,
      centerX: x + .5,
      centerY: MUZZLE_HEIGHT + drop * (1 - p) + peak * 4 * p * (1 - p),
      centerZ: z + .5,
      width: look.width, height: look.height, depth: look.depth,
      yaw: distance > 0 ? Math.atan2(dx, dz) : 0,
      pitch: distance > 0 ? -Math.atan2(slope, distance) : 0,
      // A slow tumble, fully determined by the shot and its flight progress.
      ...(shot.visual === 'stone' || shot.visual === 'boulder'
        ? { roll: 2 * Math.PI * hash01(shot.id, shot.launchTick) + p * (shot.visual === 'stone' ? 3.2 : 2) }
        : {}),
    };
    parts.push(part);
  }
  return parts;
}
