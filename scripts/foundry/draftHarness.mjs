import { Bone } from 'three';
import { mounts } from './saddlery.mjs';
const leather = 0x5e341d,
  edge = 0x98633a,
  dark = 0x3c241b,
  brass = 0xd6a152,
  spine = 'Spine';
const { sin, cos, PI } = Math;

export function draftGear(bones) {
  // The harness moves with the ribs. Its last rings stay fixed in
  // the shafts' local frame while the shoulders rise and fall.
  const end = new Bone();
  end.name = 'Shaft';
  bones.push(end);
  return mounts(bones, { reins: [0.3, 1.199, 0.127] });
}
export function straps({ g, finish, seat }) {
  // Padded collar and girth, belly band and twin traces.
  const start = g.indexCount;
  finish('leather', () => {
    const loop = (z, w, h, cy, lean, r, pigment) => {
      const path = Array.from({ length: 25 }, (_, i) => {
        const t = (i * PI) / 12;
        return [w * sin(t), cy + h * cos(t), z + lean * cos(t), r, r * 1.33];
      });
      g.tube(z > 0.35 ? 'Chest' : spine, pigment, path, 6);
    };
    loop(0.509, 0.263, 0.32, 1.257, -0.145, 0.049, dark);
    loop(0.546, 0.269, 0.315, 1.261, -0.126, 0.029, edge);
    g.tube(
      'Hips',
      leather,
      Array.from({ length: 17 }, (_, i) => {
        const t = ((i - 8) * PI) / 16;
        return [0.315 * sin(t), 1.087 + 0.327 * cos(t), -0.479 - 0.048 * cos(t), 0.014, 0.017];
      }),
      6,
    );
    loop(0.129, 0.32, 0.315, 1.046, 0, 0.023, leather);
    for (const k of [-1, 1]) {
      const shaft = 'Shaft';
      g.tube(
        spine,
        dark,
        [
          [0.257 * k, 1.248, 0.127, 0.024, 0.022],
          [0.304 * k, 1.196, 0.127, 0.025, 0.022],
          [0.395 * k, 0.923, -0.085, 0.031, 0.022, shaft],
          [0.403 * k, 0.858, -0.082, 0.032, 0.023, shaft],
          [0.397 * k, 0.821, -0.092, 0.028, 0.022, shaft],
          [0.302 * k, 0.899, 0.086, 0.023, 0.017],
          [0.248 * k, 0.836, 0.121, 0.025, 0.019],
        ],
        6,
      );
      g.tube(
        'Chest',
        leather,
        [
          [0.277 * k, 1.174, 0.548, 0.029, 0.046],
          [0.318 * k, 1.106, 0.393, 0.03, 0.038],
          [0.364 * k, 1.021, 0.214, 0.028, 0.042, [spine, shaft, 0.55]],
          [0.395 * k, 0.876, -0.085, 0.026, 0.033, shaft],
        ],
        7,
      );
      g.tube(
        spine,
        edge,
        [
          [0.287 * k, 1.201, 0.145, 0.017, 0.023],
          [0.312 * k, 1.166, -0.087, 0.017, 0.023],
          [0.314 * k, 1.127, -0.281, 0.017, 0.023, 'Hips'],
          [0.321 * k, 1.093, -0.477, 0.017, 0.023, 'Hips'],
          [0.299 * k, 1.063, -0.611, 0.016, 0.023, 'Hips'],
          [0.226 * k, 1.032, -0.738, 0.016, 0.027, 'Hips'],
          [0.138 * k, 1.026, -0.792, 0.016, 0.027, 'Hips'],
          [0, 1.024, -0.82, 0.016, 0.026, 'Hips'],
        ],
        6,
      );
    }
  });
  finish('gold', () => {
    for (const k of [-1, 1]) {
      for (const [y, z, x, j] of [
        [1.197, 0.557, 0.29, 'Chest'],
        [1.196, 0.13, 0.312, spine],
        [0.882, -0.085, 0.423, 'Shaft'],
      ]) {
        g.blob(j, brass, x * k, y, z, 0.014, 0.038, 0.037, 8, 4);
      }
    }
  });
  return { start, end: g.indexCount, reins: seat.reins };
}
