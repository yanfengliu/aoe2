import { Matrix4, Vector3 } from 'three';

import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT } from '../voxel/aoeVoxelGeometry';
import { sampleWaves, type WaveClock } from '../voxel/seaState';
import { artwork } from './artwork';
import type { ShipWakes } from './ShipWakes';
import { tailOffset } from './submerged';
import type { ModelBatch } from './ModelBatch';

// The leader stays over the center of the food tile. The two smaller
// followers leave room for its tail to sweep past their gill covers.
export const finClearance = .009;
export const school = [
  { across: 0, ahead: -.004, size: 1, angle: 0, tint: 0xfffee9 },
  { across: .223, ahead: -.099, size: .78, angle: .146, tint: 0xcedfdf },
  { across: -.219, ahead: -.108, size: .691, angle: -.182, tint: 0xf7dcb8 },
] as const;

const m = new Matrix4(), scale = new Vector3();
const turn = Math.PI * 2;

// The sea is opaque. Move the visible surface towards the camera along
// its sightline so the fish sits half a body deeper without clipping the
// lower fins. The torso center lies 46% of the way up the mesh.
export function waterlineOffset(k: number): number {
  const draft = .23 * artwork.fish.size[1] * k;
  return (draft + finClearance) * VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT / ISO_TILE_HEIGHT;
}

export function placeSchool(
  batch: ModelBatch, waves: WaveClock, wakes: ShipWakes | undefined, field: boolean, x: number, ground: number, z: number,
  { yaw, sx: size, seed }: { yaw: number; sx: number; seed: number },
) {
  const clock = waves.timeMs * .001;
  const memory = !wakes;
  const wake = wakes?.put('fish', x, z, ground, yaw, 1, 0, (clock + seed * 16) % 64) ?? -1;
  const tail = -.5 * artwork.fish.size[2];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < school.length; i++) {
    const fish = school[i];
    const start = seed * turn + 2.31 * i;
    const course = start + clock * (1.23 + .12 * i);
    const stroke = start + (7.52 + .631 * i) * clock + .75 * Math.sin(course);
    const drift = memory ? 0 : i === 0 ? .32 : 1;
    const across = size * (fish.across + drift * .015 * Math.sin(course));
    const ahead = size * (fish.ahead + drift * .038 * Math.cos(.71 * course));
    const px = x + c * across + s * ahead;
    const pz = z - s * across + c * ahead;
    const wave = memory ? undefined : sampleWaves(waves, px, pz);
    const k = size * fish.size;
    const heading = yaw + fish.angle + (memory ? 0 : .104 * Math.cos(course) + .044 * Math.sin(stroke));
    // The opaque sea already contains the riverbed. Composite the fish
    // on that surface at their apparent depth, with the local wave slope
    // displacing the image sideways. A remembered school stays motionless.
    const rise = finClearance + .117 * (wave?.height ?? 0);
    const shift = waterlineOffset(k);
    m.makeRotationY(heading).scale(scale.set(k, k, k));
    m.setPosition(px + shift - .038 * (wave?.dx ?? 0), ground + rise, pz + shift - .038 * (wave?.dz ?? 0));
    const bend = .45 * Math.sin(stroke);
    batch.put('fish', m, fish.tint, memory ? .37 : bend, field ? 'field' : undefined);
    if (wake >= 0) wakes?.tail(wake, i, m, tailOffset(tail, bend), tail);
  }
}
