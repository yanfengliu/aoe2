import { box, beam, brass, group, light, round } from './joinery.mjs';
import { boards } from './dwellings.mjs';

export const jade = 0x32675b,
  clay = 0x9b4b32;
export function medallion(g, x, y, z, r) {
  const seal = group(g, x, y, z);
  for (const [k, c] of [0x795338, brass, jade, 0xd39c4c].entries()) {
    round(seal, c, 0, 0, k * 0.013, r * (1 - k * 0.177), 0.016, r * (1 - k * 0.177), 14).rotation.x = Math.PI / 2;
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    box(seal, brass, Math.sin(a) * r * 0.73, Math.cos(a) * r * 0.73, 0.032, 0.017, r * 0.201, 0.021).rotation.z = -a;
  }
}

export function opening(g, x, y, z, h, w) {
  const q = group(g, x, y, z);
  box(q, 0x423124, 0, h * 0.5, 0, w + 0.035, h + 0.013, 0.052);
  boards(q, 0, h * 0.5, 0.029, w, h, 0x915238);
  box(q, 0x34251b, 0, h * 0.5, 0.041, 0.009, h * 0.999, 0.008);
  for (const sign of [-1, 1]) {
    box(q, jade, sign * (w * 0.5 + 0.043), h * 0.5, 0.011, 0.07, h + 0.038, 0.134);
    box(q, 0xd7b56a, sign * (w * 0.5 + 0.043), h * 0.514, 0.073, 0.027, h * 0.879, 0.025);
    for (const y of [0.097, h - 0.071]) {
      box(q, 0x763e2a, sign * (w * 0.5 + 0.043), y, 0.087, 0.055, 0.056, 0.029).rotation.z = Math.PI / 4;
    }
  }
  box(q, beam, 0, h + 0.027, 0.027, w + 0.23, 0.059, 0.178);
  box(q, light, 0, h + 0.068, 0.043, w + 0.284, 0.031, 0.197);
}
