import { Matrix4, Vector3 } from 'three';
import type { Smoke } from './Smoke';
import type { ModelBatch } from './ModelBatch';
import { artwork, type ArtworkId } from './artwork';
import { smoothstep } from '../voxel/voxelMath';

export interface RoofEffects {
  flames: ModelBatch;
  smoke: Smoke;
}

const emit = new Matrix4(), sway = new Matrix4();
const point = new Vector3(), scale = new Vector3();

// Time comes from the presented snapshot, including at a seek. Emit at a
// fixed phase per roof, then lift, disperse and fade before reusing a slot.
function plume(batch: Smoke, time: number, size: number, phase: number): void {
  const clock = time / 1620 + phase;
  const drift = Math.sin(time * 0.0021 + phase);
  for (let j = 0; j < 5; j++) {
    const t = clock + j / 5;
    const age = t - Math.floor(t);
    const alpha = 0.67 * smoothstep(age * 6) * (1 - smoothstep((age - 0.19) / 0.81));
    const s = size * (0.445 + 0.86 * age);
    const wind = age * (0.27 + 0.51 * age);
    const swirl = 0.137 * Math.sin(age * 8.5 + phase + j * 1.55);
    emit.makeRotationY(phase + age * 2.5 + j).scale(scale.setScalar(s));
    emit.setPosition(
      point.x + (wind + swirl) * size,
      point.y + (0.315 + age * 1.884) * size,
      point.z + (swirl - wind * 0.517 + drift * age * 0.186) * size,
    );
    batch.put(emit, age < 0.25 ? 0x584039 : 0x514e52, alpha);
  }
  // A low glow and two small sparks share the volume material and draw.
  const pulse = Math.sin(time * 0.011 + phase);
  emit.identity().scale(scale.setScalar(size * (1.32 + 0.163 * pulse)));
  emit.setPosition(point.x, point.y + size * .209, point.z);
  batch.put(emit, 0xff7e13, 0.29 + 0.067 * pulse);
  for (let j = 0; j < 2; j++) {
    const t = time / 826 + phase + j * .5;
    const age = t - Math.floor(t);
    const offset = Math.sin(phase + age * 5.1 + j * 3);
    emit.makeRotationX(age * 4).scale(scale.setScalar(size * (0.158 - 0.071 * age)));
    emit.setPosition(
      point.x + (0.23 * offset + 0.43 * age) * size,
      point.y + (0.367 + age * 1.17) * size,
      point.z + (0.15 * offset - 0.238 * age) * size,
    );
    batch.put(emit, 0xffc03d, 0.78 * Math.sin(age * Math.PI));
  }
}

/** Use the fractured mesh where available and the baked points on intact surfaces.
 * Use the building's own transform to follow its architecture and orientation. */
export function addFire(
  effects: RoofEffects,
  key: ArtworkId,
  base: Matrix4,
  time: number,
  count: number,
  size: number,
  damaged?: readonly number[][],
  mounts?: readonly Matrix4[],
): number {
  const sources = damaged ?? artwork[key].hull?.fire ?? [];
  const n = Math.min(count, sources.length);
  for (let i = 0; i < n; i++) {
    point.fromArray(sources[i]).applyMatrix4(base);
    const phase = i * 3.684 + point.x * 6.61 + point.z * 4.2;
    if (mounts) point.fromArray(sources[i]).applyMatrix4(mounts[i]);
    const wobble = Math.sin(time * 0.011 + phase);
    const flame = (1.036 + 0.113 * wobble + 0.079 * Math.sin(time * 0.024 + 8 * phase)) * size;
    emit.makeRotationY(phase + 0.15 * Math.sin(time * 0.006))
      .multiply(sway.makeRotationZ(0.13 * wobble - 0.113))
      .scale(scale.set(size, flame, size));
    emit.setPosition(point.x, point.y - size * 0.132, point.z);
    effects.flames.put('flame', emit, 0xffffff, (time * 0.0016 + phase) % (2 * Math.PI));
    plume(effects.smoke, time, size, phase);
  }
  return n;
}
