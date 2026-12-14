import { beam, box, brass, flag, group, light, round, stone, team, timber } from './joinery.mjs';
import { masonry } from './masonry.mjs';

// Model both frontages in the source house's axes. In the courtyard
// the gable faces right and the long wall opens onto a walled garden.
export function lot(court, yaw = 0) {
  const root = group();
  const house = group(root);
  if (court) {
    house.position.set(-0.034, 0, -0.115);
    house.rotation.y = Math.PI / 2;
    house.scale.set(0.83, 1, 0.882);
    for (const sign of [-1, 1]) {
      const wall = group(root, sign * 0.81, 0, 0.587, (sign * Math.PI) / 2);
      box(wall, 0x786652, 0, 0.085, 0, 0.71, 0.17, 0.133);
      masonry(wall, 0.706, 0.063, 0, 0.169, 5, 3);
      box(wall, light, 0, 0.187, 0, 0.736, 0.037, 0.158);
      const gate = group(root, sign * 0.72, 0, 0.843);
      box(gate, stone, 0, 0.103, 0, 0.203, 0.206, 0.204);
      box(gate, light, 0, 0.219, 0, 0.235, 0.035, 0.233);
    }
    round(root, 0x785335, -0.72, 0.321, 0.843, 0.067, 0.17, 0.059);
    flag(group(root, -0.72, 0.357, 0.843, yaw), 0, 0, 0, 0.838);
    box(root, team, -0.72, 0.128, 0.951, 0.134, 0.164, 0.015);
    box(root, brass, -0.72, 0.071, 0.961, 0.14, 0.016, 0.009);
  }
  return { root, house };
}

export function paving(g, x, z, w, h, n = 3) {
  for (let i = 0; i < n; i++) {
    const rise = h * (1 - i / n);
    box(g, i % 2 ? 0xbba387 : 0xa99781, x, rise * 0.5, z + 0.087 * i, w + 0.013 * i, rise, 0.085);
  }
}

export function lantern(g, x, y, z) {
  const l = group(g, x, y, z);
  timber(l, beam, [0, 0.077, 0], [0, 0.077, 0.092], 0.015);
  round(l, 0x4d392e, 0, 0.053, 0.078, 0.012, 0.055);
  round(l, 0xfac36f, 0, 0, 0.078, 0.035, 0.088, 0.036, 6);
  round(l, beam, 0, 0.052, 0.078, 0.051, 0.033, 0.017, 6);
  round(l, beam, 0, -0.046, 0.078, 0.034, 0.019, 0.047, 6);
}
