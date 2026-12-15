import { Matrix4, Vector3 } from 'three';
import { hash01 } from '../../game/content/visualHash';
import { smoothstep } from '../voxel/voxelMath';
import type { ArtworkId } from './artwork';
import type { ModelBatch } from './ModelBatch';

// Centers of the open flues relative to the foot of each decoded mesh.
// The forge has a broad square lip above the soot at the bottom of its throat.
export const flues: Partial<Record<ArtworkId, readonly [number, number, number]>> = {
  town: [-1.352, 2.289, -0.547],
  chapel: [0.961, 1.683, -0.923],
  croft: [-0.692, 1.73, -0.353],
  gable: [-0.471, 1.936, -0.492],
  alpineHall: [-1.621, 1.916, -0.111],
  alpineHouse: [0.317, 1.46, -0.317],
  alpineCourt: [-0.308, 1.46, -0.449],
  forge: [-0.556, 2.533, -0.357],
};

const mouth = new Vector3();
const puff = new Matrix4();

/** Pale cooking smoke follows the presented time and the lot, even after a
 * seek or a change of owner. The forge has a wider, hotter updraft. */
export function addHearth(batch: ModelBatch, key: ArtworkId, base: Matrix4, time: number): void {
  const socket = flues[key];
  if (!socket) return;
  mouth.fromArray(socket).applyMatrix4(base);
  const seed = hash01(base.elements[12], base.elements[14], 903);
  const forge = key === 'forge';
  const clock = time / (forge ? 2570 : 3480) + seed;
  const wind = 0.47 + 0.11 * Math.sin(time * 0.00086);
  for (let j = 0; j < 4; j++) {
    const t = clock + j / 4;
    const age = t - Math.floor(t);
    const curl = Math.sin(8 * age + 6 * seed + j * 1.92);
    const drift = age * (0.08 + wind * age + 0.076 * curl);
    // The first quarter rises slowly so each wisp joins its predecessor at the lip.
    const lift = age * (0.49 + 0.51 * age) * (forge ? 1.16 : 0.96);
    const size = (forge ? 0.56 : 0.375) + age * 0.7;
    const intensity = 0.225 + 0.061 * Math.sin(time * 0.0011 + seed * 11 + j);
    const alpha = intensity * smoothstep(age * 8) * (1 - smoothstep((age - 0.24) / 0.76));
    puff.makeScale(size, size * 1.18, size).setPosition(
      mouth.x - drift, mouth.y + 0.018 + lift, mouth.z + drift * 0.62,
    );
    batch.put('smoke', puff, forge ? 0xe5e1d7 : 0xf8efdf, alpha);
  }
}
