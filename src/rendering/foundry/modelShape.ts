import { flankPivot, FLANK_RISE, METRE } from './worldScale';
import { cartOffsets, horseDrawn, standardScale, vehicleScale, wagonPennant } from './rolling';
import type { ProjectedEntityView, UnitType } from '../../game/simulation/types';
import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../voxel/aoeVoxelGeometry';
import type { ShadowCasterBand } from '../voxel/aoeVoxelShadowShape';
import { quarryHeight } from './quarry';
import { resourceWidth } from './landscapeLight';
import { shadowFan } from '../voxel/aoeVoxelShadowFan';
import { casterShadowParts } from '../voxel/aoeVoxelCastShadows';
import { hash01, makePart, type VoxelPart } from '../voxel/aoeVoxelRecipeTypes';
import type { AoeUnitAnimationState } from '../voxel/aoeVoxelUnitAnimation';
import { sampleUnitAttack } from '../voxel/aoeVoxelUnitAttackSampling';
import { unitVisualProfile, type UnitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import { artwork, type ArtworkId } from './artwork';
import { buildingHull, wallJunctions, type WallAxis } from './buildingShape';
import { maxHullRise, shipSection } from './shipSection';
import { finClearance, school, waterlineOffset } from './school';
import { FORWARD_SCALE, humanScale, mountScale } from './stride';
import { modelFor, mountModel } from './modelSelection';

const turn = Math.PI * 2;
const resourceHeight: Partial<Record<ArtworkId, number>> = {
  pine: 1.99,
  fir: 2.13,
  cedar: 1.72,
  linden: 1.69,
  birch: 1.78,
  elm: 1.75,
  oak: 1.636,
  maple: 1.79,
  cutTrunk: artwork.cutTrunk.size[1],
  lastTrunk: artwork.lastTrunk.size[1],
  cutBirch: artwork.cutBirch.size[1],
  lastBirch: artwork.lastBirch.size[1],
  gold: 0.558,
  berries: 0.58,
  berryTrail: 0.48,
  berryDome: 0.645,
  limestone: 0.47,
  stoneLedge: 0.44,
  splitStone: 0.51,
  goldVein: 0.542,
  goldLode: 0.555,
  relic: 0.86,
  fish: 0.171,
  // Measure the standing outline, including a stag's antlers.
  boar: 1.19 * METRE,
  deer: 1.91 * METRE,
  sheep: 0.93 * METRE,
  wolf: 1.01 * METRE,
};

// Herd members are spawned together. Space their initial headings around
// a turn with the golden angle and a little deterministic variation. Once
// an animal walks or attacks the displayed direction takes precedence.
function herdFacing(id: number): number {
  return (id * .38196601125 + .08 * hash01(id, 2, 64)) % 1;
}

export interface AnimalMotion {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly step: number;
  readonly moving: number;
}

// A stand of conifers contains saplings as well as mature trees. Weight
// sizes toward maturity, independently of foliage brightness. Use only
// the tree's own cell so visibility and harvests cannot move the crown.
function growth(key: ArtworkId, view: ProjectedEntityView, seed: number): number {
  if (key !== 'pine' && key !== 'fir') return 0.913 + 0.169 * seed;
  const remaining = 1 - hash01(view.x, view.y, 102);
  return 1.08 - 0.48 * remaining * remaining;
}

// Separate the long axes of adjacent outcrops and crowns, including on
// diagonals. A little scatter softens the pattern without lining them up.
function landscapeFacing(view: ProjectedEntityView): number {
  const scatter = hash01(view.x, view.y, 963);
  if (view.entityType === 'gold-mine' || view.entityType === 'stone-mine'
    || (view.entityType === 'tree' && (!view.woodPile || view.isMemory))) {
    return (view.x * .38196601125 + view.y * .22360679775 + .032 * scatter) % 1;
  }
  return scatter;
}

export function resourceFit(key: ArtworkId, view: ProjectedEntityView) {
  const model = artwork[key];
  const seed = hash01(view.x, view.y, 101);
  const height = resourceHeight[key] ?? 1;
  const sy = (height * (model.rig ? 1 : growth(key, view, seed))) / model.size[1];
  const width = resourceWidth[key] ?? 1;
  const angle = model.rig ? herdFacing(view.id) : landscapeFacing(view);
  // A whole turn sometimes hid the final log behind the stump. Lay the
  // stack to either side, angled so one freshly sawn end faces the camera.
  const yaw = view.woodPile && !view.isMemory
    ? (angle < .5 ? 0 : Math.PI / 2) + ((2 * angle) % 1 - .5) * .68
    : angle * turn;
  const vertical = view.isMemory ? sy : sy * quarryHeight(view.oreCut);
  return { sx: sy * (model.rig ? 1.096 : width), sy: vertical, sz: sy * width, seed, yaw };
}

export function vehicleStandard(key: ArtworkId, profile: UnitVisualProfile): ArtworkId | undefined {
  if (profile.elite) return 'pennant';
  if (key !== 'catapult' && key !== 'scorpion' && profile.weapon !== 'ram') return;
  return profile.tier === 3 ? 'pennant' : profile.tier === 2 ? 'streamer' : undefined;
}

export function unitFit(key: ArtworkId, profile: UnitVisualProfile) {
  const vehicle = profile.role === 'ship' || profile.role === 'siege' || key === 'warWagon';
  if (vehicle) {
    const k = vehicleScale(key, profile);
    const sy = horseDrawn(key) || profile.weapon === 'ram' ? k : k * (1 + profile.tier * 0.035);
    const draft = profile.role === 'ship' ? sy * shipSection(key).draft : 0;
    return { vehicle, sx: k, sy, sz: k, mount: undefined, saddle: 0, seat: 0, along: 0, draft };
  }
  const mount = mountModel(profile);
  const size = humanScale(profile);
  const tack = mount ? artwork[mount].saddle : undefined;
  const saddle = mount ? mountScale(profile) : 0;
  const seat = tack ? tack.center[1] * saddle - artwork[key].rider!.center[1] * size : 0;
  const along = tack ? -tack.center[2] * saddle : 0;
  return { vehicle, sx: size * 1.13, sy: size, sz: size * FORWARD_SCALE, mount, saddle, seat, along, draft: 0 };
}

/** Only the stable, sun-facing outline and the decoration height need
 * slabs. Pointer hits use the posed mesh, including props and extremities. */
export function modelHull(
  e: ProjectedEntityView,
  identity: string,
  ground: number,
  axis?: WallAxis,
  animation?: AoeUnitAnimationState,
  animal?: AnimalMotion,
  shadow = true,
): VoxelPart[] | undefined {
  if (e.layer === 'building' || e.entityType === 'farm') return buildingHull(e, identity, ground, axis, shadow);
  const key = modelFor(e);
  if (!key || !artwork[key].hull) return;
  const parts: VoxelPart[] = [];
  // The school swims under the surface and casts no land shadow.
  const bands: ShadowCasterBand[] | null = shadow && !e.isMemory && key !== 'fish' ? [] : null;
  const x = e.x + 0.5,
    z = e.y + 0.5;
  function add(id: ArtworkId, sx: number, sy: number, sz: number, yaw: number, seat = 0, fallen = false, draft = 0, ox = 0, oz = 0) {
    const first = parts.length;
    const body = artwork[id];
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const shape = (seat ? body.seated : undefined) ?? body.hull!;
    for (const [cx, cy, cz, dx, dy, dz] of shape.slabs) {
      const ax = fallen ? flankPivot(id) - cy * sx : cx * sx;
      const ay = fallen ? FLANK_RISE + cx * sy : seat + cy * sy - draft;
      const height = (fallen ? dx : dy) * sy;
      const clipped = draft ? Math.max(0, height / 2 - ay) : 0;
      if (clipped >= height) continue;
      const az = cz * sz;
      parts.push(
        makePart(
          e,
          identity,
          'hull-' + parts.length,
          'matte',
          e.tint,
          x + ox + ax * c + az * s,
          ground + ay + clipped / 2,
          z + oz - ax * s + az * c,
          (fallen ? dy : dx) * sx,
          height - clipped,
          dz * sz,
          { yaw },
        ),
      );
    }
    if (!bands) return;
    if (body.shade && !fallen) {
      const fan = shadowFan(body.shade.points, x, z, sx, sy, sz, yaw, body.size[1]);
      parts.push(...casterShadowParts(e, identity, 'resource-shadow', ground, { fan }));
      return;
    }
    // Each mesh has six height slices. Project adjacent slices together
    // to keep at most two solid outlines per body. A rider starts a new
    // pair even when the mount's bottom slices are under the ground.
    const start = (bands.at(-1)?.group ?? -1) + 1;
    for (let i = first; i < parts.length; ++i) {
      const p = parts[i]!;
      const low = Math.max(ground, p.centerY - p.height / 2);
      const high = p.centerY + p.height / 2;
      if (high <= low) continue;
      bands.push({
        x0: p.centerX - p.width / 2,
        x1: p.centerX + p.width / 2,
        z0: p.centerZ - p.depth / 2,
        z1: p.centerZ + p.depth / 2,
        yaw,
        group: start + Math.floor((i - first) / 3),
        lift: low - ground,
        height: high - low,
      });
    }
  }
  if (e.layer === 'unit') {
    const profile = unitVisualProfile(e.entityType as UnitType)!;
    const { sx, sy, sz, mount, saddle, seat, along, draft } = unitFit(key, profile);
    const yaw = animation ? Math.atan2(animation.directionX, animation.directionZ) : 0;
    if (mount) add(mount, saddle, saddle, saddle, yaw, 0, false, 0, along * Math.sin(yaw), along * Math.cos(yaw));
    if (horseDrawn(key)) {
      const team = cartOffsets(key, yaw, sx);
      add('dray', sx, sy, sz, yaw, 0, false, 0, team.horseX, team.horseZ);
      add(key, sx, sy, sz, yaw, 0, false, 0, team.cartX, team.cartZ);
    } else add(key, sx, sy, sz, yaw, seat, false, draft);
  } else {
    const { sx, sy, sz, yaw } = resourceFit(key, e);
    if (key === 'fish') {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const { across, ahead, size, angle } of school) {
        const k = size * sx;
        const shift = waterlineOffset(k);
        add(key, k, k, k, yaw + angle, finClearance, false, 0,
          shift + sx * (c * across + s * ahead), shift + sx * (c * ahead - s * across));
      }
    } else add(key, sx, sy, sz, animal?.heading ?? yaw, 0, e.wildlifeAlive === false);
  }
  const suffix = e.layer === 'unit' ? 'unit-shadow' : 'resource-shadow';
  if (bands?.length) parts.push(...casterShadowParts(e, identity, suffix, ground, bands));
  return parts;
}

// A low stern towards the rear of the screen can project above a higher
// mast. Measure the upper outline after yaw, accounting for the ship's bob.
export function mobileCrown(e: ProjectedEntityView, parts: readonly VoxelPart[], top: number): number {
  if (e.layer !== 'unit') return top;
  const profile = unitVisualProfile(e.entityType as UnitType);
  if (profile?.role !== 'ship' && profile?.role !== 'siege' && profile?.signature !== 'wagon-plating') return top;
  const lift = ISO_TILE_HEIGHT / (2 * rise);
  let high = top;
  const heading = parts[0]?.yaw ?? 0;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  for (const p of parts) {
    if (p.surface === 'shadow') continue;
    const back = (Math.abs(c - s) * p.width + Math.abs(c + s) * p.depth) / 2;
    const offset = e.x + e.y + 1 - p.centerX - p.centerZ;
    high = Math.max(high, p.centerY + p.height / 2 + (offset + back) * lift);
  }
  const key = modelFor(e);
  const standard = key && vehicleStandard(key, profile);
  if (standard) {
    const [w, h, d] = artwork[standard].size;
    const flag = h + ((Math.abs(c - s) * w + Math.abs(c + s) * d) * lift) / 2;
    if (key === 'warWagon') {
      const scale = vehicleScale(key, profile);
      const mast = wagonPennant(scale);
      high = Math.max(high, mast.y * scale + standardScale * flag + Math.max(0, (c + s) * mast.behind * lift));
    } else high = Math.max(high, top * 0.435 + standardScale * flag);
  }
  return high + (profile.role === 'ship' ? maxHullRise : 0);
}

/** Frame-local topology and facing. Reset on a seek or a new bridge. */
export class ModelContext {
  walls = new Map<number, WallAxis>();
  private previous = new Map<string, AnimalMotion>();
  private current = new Map<string, AnimalMotion>();
  private time = 0;
  private dt = 0;

  begin(views: readonly ProjectedEntityView[], time: number): void {
    this.walls = wallJunctions(views);
    this.dt = Math.max(0, time - this.time);
    this.previous = time < this.time ? new Map() : this.current;
    this.current = new Map();
    this.time = time;
  }

  motion(view: ProjectedEntityView, identity: string): AnimalMotion | undefined {
    if (view.layer !== 'resource' || view.isMemory) return;
    const key = modelFor(view);
    if (!key || !artwork[key].rig) return;
    const before = this.previous.get(identity);
    const x = view.x + 0.5,
      z = view.y + 0.5;
    const dx = x - (before?.x ?? x),
      dz = z - (before?.z ?? z);
    const distance = Math.hypot(dx, dz);
    const strike = sampleUnitAttack(view, this.time);
    const heading = strike
      ? Math.atan2(strike.directionX, strike.directionZ)
      : distance > 1e-5
        ? Math.atan2(dx, dz)
        : (before?.heading ?? herdFacing(view.id) * turn);
    const moving = distance > 1e-5 ? 1 : Math.max(0, (before?.moving ?? 0) - this.dt / 154);
    const step = ((before?.step ?? 0) + distance / (0.766 * (resourceHeight[key] ?? 1))) % 1;
    const next = { x, z, heading, step, moving };
    this.current.set(identity, next);
    return next;
  }

  reset(): void {
    this.walls.clear();
    this.current.clear();
    this.previous.clear();
    this.time = 0;
  }
}
