import { Faces } from './faces.mjs';
import { beam, box, group, team, timber } from './joinery.mjs';

// Lime plaster reveals a narrow strip of shade behind the woven
// screen. Offset the slats to keep the two layers visibly distinct.
export function screen(g, x, y, z, w, h, blue = false) {
  const frame = group(g, x, y, z);
  const edge = blue ? 0x337574 : 0x73412b;
  box(frame, 0x392c24, 0, 0, 0.013, w, h, 0.026);
  for (const s of [-1, 1]) {
    box(frame, edge, s * w * 0.517, 0, 0.028, 0.028, h + 0.034, 0.052);
    box(frame, edge, 0, s * h * 0.519, 0.025, w + 0.047, 0.028, 0.047);
  }
  box(frame, 0xcd9768, 0, -h * 0.55, 0.034, w + 0.099, 0.031, 0.112);
  for (let i = -2; i <= 2; i++) {
    box(frame, 0xb4814a, (w * i) / 5, 0, 0.034, 0.011, h, 0.012);
    box(frame, 0xa97546, 0, (h * i) / 5, 0.043, w, 0.01, 0.009);
  }
}

export function spread(g, x, y, z, w, h, over, red) {
  // A rug follows the terrace, turns at the parapet and hangs clear
  // of the plaster. Its woven borders and tassels are separate parts.
  const ink = red ? 0x97513c : 0x397071;
  const rug = group(g, x, y, z);
  const bands = [ink, 0xdcb269, 0x603b2e, 0xdcb269, ink];
  box(rug, ink, 0, 0.004, -over / 2, w, 0.011, over);
  box(rug, ink, 0, -h / 2, 0, w, h + 0.015, 0.011);
  for (const sign of [-1, 1]) {
    box(rug, 0xe2bd7b, sign * w * 0.43, 0.011, -over / 2, 0.018, 0.006, over);
    box(rug, 0xe2bd7b, sign * w * 0.43, -h / 2, 0.007, 0.018, h, 0.006);
  }
  for (let i = 0; i < 5; i++) {
    box(rug, bands[i], 0, -h + 0.017 + i * 0.016, 0.011, w, 0.015, 0.006);
  }
  const motif = new Faces();
  for (let i = -1; i <= 1; i++) {
    const a = i * w * 0.227,
      b = -h * 0.308,
      r = 0.087 * w;
    motif.quad(0xf0c983, [a - r, b, 0.009], [a, b - r, 0.009], [a + r, b, 0.009], [a, b + r, 0.009]);
  }
  motif.addTo(rug);
  for (let i = -5; i <= 5; i++)
    box(rug, i % 2 ? 0xefd29b : 0xc79961, (w * i) / 11, -h - 0.013, 0, 0.008, 0.029 + (i % 3) * 0.004, 0.008);
}

export function shade(g, y, depth, warm) {
  const awning = group(g, -0.052, y, 0.885);
  const col = warm ? 0xaa4935 : 0x447576;
  for (const side of [-1, 1]) {
    const x = side * 0.284;
    box(awning, beam, x, -y * 0.5, 0, 0.04, y, 0.04);
    box(awning, 0xbe966b, x, 0.015, 0, 0.059, 0.071, 0.06);
    timber(awning, beam, [x, -0.048, 0.039], [x, -0.019, -depth], 0.036);
    timber(awning, beam, [x, -0.145, 0], [x, -0.033, -0.146], 0.025);
  }
  box(awning, beam, 0, -0.018, 0.012, 0.621, 0.037, 0.042);
  box(awning, beam, 0, 0.046, 0.018 - depth, 0.675, 0.042, 0.108);
  const cloth = new Faces();
  const p = (i, t) => {
    const u = i / 12 - 0.5;
    return [u * 0.634, 0.032 + 0.046 * t - 0.044 * Math.sin(t * Math.PI) - (0.021 - 0.08 * u * u), 0.039 - depth * t];
  };
  for (let i = 0; i < 12; i++) {
    const dye = i === 0 || i === 11 ? 0xe0bb78 : i === 2 || i === 9 ? 0xead5ac : col;
    for (let j = 0; j < 6; j++) {
      const t = j / 6,
        u = (j + 1) / 6;
      const args = [dye, p(i, t), p(i + 1, t), p(i + 1, u), p(i, u)];
      cloth.quad(...args);
      cloth.quad(...args, true);
    }
    const a = p(i, 0),
      b = p(i + 1, 0);
    cloth.quad(dye, a, [a[0], a[1] - 0.041, 0.046], [b[0], b[1] - 0.041, 0.046], b);
  }
  cloth.addTo(awning);
  for (let i = 0; i < 10; i++)
    box(awning, i % 2 ? 0xecd5a5 : col, (i - 4.5) * 0.062, -0.039, 0.041, 0.015, 0.04, 0.009);
  box(awning, team, 0.286, -0.194, 0.024, 0.045, 0.14, 0.007);
}
