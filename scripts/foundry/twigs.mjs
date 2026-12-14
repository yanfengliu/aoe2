import { Color } from 'three';
import { angle, from } from './sprays.mjs';
import { frond, sprig } from './leaves.mjs';

// Each fork in the source tree supplies a scaffold. Grow the terminal
// twigs from points on that wood, pointing out into the old crown volume.
const habits = {
  oak: [6, 8, 0.379, 0.137],
  elm: [8, 11, 0.376, 0.106],
  linden: [8, 11, 0.45, 0.114],
  birch: [8, 10, 0.337, 0.098],
  maple: [7, 11, 0.497, 0.117],
};
export function fork(mesh, kind, i, elbow, center, w, h, d, height, hue) {
  const [shoots, count, width, fraction] = habits[kind] ?? [3];
  const seed = angle * i;
  for (let j = 0; j < shoots; j++) {
    const turn = seed + j * angle;
    const reach = 0.704 + 0.249 * Math.sin(3.421 * turn);
    const port = elbow.clone().lerp(center, 0.352 + (0.648 * j) / (shoots - 1));
    const out = center.clone();
    out.x += Math.cos(turn) * w * reach;
    out.z += Math.sin(turn) * d * reach;
    out.y += h * (-0.373 + (1.204 * j) / (shoots - 1) + 0.17 * Math.cos(i * 3.676 + j * 2.24));
    if (kind === 'cedar') {
      frond(mesh, kind, port, out, 0.071 * height, hue, turn);
      continue;
    }
    const dye = new Color(hue)
      .lerp(new Color(kind === 'maple' ? 0x8a4926 : 0x475332), 0.241)
      .multiplyScalar(0.688 + (0.323 * j) / shoots + 0.113 * Math.sin(i + j));
    sprig(mesh, kind, port, out, turn, count, dye.getHex(), height * fraction, width, true);
  }
}

export function whorl(mesh, kind, origin, turn, r, tilt, hue, level) {
  const tip = from(origin, turn, r * (kind === 'pine' ? 0.615 : 0.639), Math.sin(tilt) * r * 0.731);
  const c = new Color(hue).multiplyScalar(1.013 + 0.131 * Math.cos(turn));
  frond(
    mesh,
    kind,
    origin,
    tip,
    r * ((kind === 'pine' ? 0.477 : 0.437) + 0.002 * level),
    c.getHex(),
    turn + level * 0.655,
  );
}
