// In-flight models use the recorded trajectory and the display clock.
// Damage and the tick of impact belong to the simulation.
import type { ProjectedFrameView, ProjectedProjectileView } from '../../game/simulation/types';
import { VOXEL_COLORS, type VoxelPart } from './aoeVoxelRecipeTypes';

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
  bolt: { width: 0.13, height: 0.13, depth: 0.62, tint: VOXEL_COLORS.timber, arc: 0.45 },
  // Mangonel stone.
  stone: { width: 0.34, height: 0.34, depth: 0.34, tint: VOXEL_COLORS.stoneDark, arc: 1.3 },
  // Trebuchet boulder: the biggest thing in the air, on the highest arc.
  boulder: { width: 0.46, height: 0.46, depth: 0.46, tint: VOXEL_COLORS.stone, arc: 1.75 },
  // Cannonball: small, dark iron, and nearly flat — it is fast.
  cannonball: { width: 0.24, height: 0.24, depth: 0.24, tint: VOXEL_COLORS.steelDark, arc: 0.3 },
};

function progressOf(shot: ProjectedProjectileView, tick: number): number {
  const span = shot.impactTick - shot.launchTick;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (tick - shot.launchTick) / span));
}

export function createProjectileParts(frame: ProjectedFrameView | null, alpha = 0): VoxelPart[] {
  if (!frame || frame.projectiles.length === 0) return [];
  const parts: VoxelPart[] = [];
  const fraction = Math.max(0, Math.min(1, alpha));
  for (const shot of frame.projectiles) {
    const dx = shot.aimX - shot.originX;
    const dz = shot.aimY - shot.originY;
    const look = LOOKS[shot.visual];
    const distance = Math.hypot(dx, dz);
    const peak = ARC_PEAK * look.arc * Math.min(1, distance / 6);
    const drop = shot.fromBuilding ? 1.85 : 0;
    const tick = progressOf(shot, frame.tick);
    const p = fraction ? progressOf(shot, frame.tick + fraction) : tick;
    const x = shot.originX + dx * p;
    const z = shot.originY + dz * p;
    // A visible shot may cross into fog between simulation samples.
    if (p !== tick && (Math.floor(x) !== Math.floor(shot.originX + dx * tick)
        || Math.floor(z) !== Math.floor(shot.originY + dz * tick))
        && !frame.visibleCells.includes(Math.floor(z) * frame.mapWidth + Math.floor(x))) continue;
    const slope = 4 * peak * (1 - 2 * p) - drop;
    const part: VoxelPart = {
      key: 'ui:projectile:' + shot.id,
      surface: shot.visual === 'arrow' ? 'arrow' : 'ui', tint: look.tint,
      centerX: x + .5,
      centerY: MUZZLE_HEIGHT + drop * (1 - p) + peak * 4 * p * (1 - p),
      centerZ: z + .5,
      width: look.width, height: look.height, depth: look.depth,
      yaw: distance > 0 ? Math.atan2(dx, dz) : 0,
      pitch: distance > 0 ? -Math.atan2(slope, distance) : 0,
    };
    parts.push(part);
  }
  return parts;
}
