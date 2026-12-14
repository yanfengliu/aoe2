import { markSurface } from './finishes.mjs';
import { Faces } from './faces.mjs';
import { brass, group, round } from './joinery.mjs';

export const verdigris = [0x446565, 0x386257, 0x45706d, 0x385852, 0x395753, 0x243c3b, 0x4d7164, 0x406760];
// Raised seam caps follow the curvature from drum to finial. Turn the
// lower lip over the next sheet so the courses overlap in grazing light.
export function dome(parent, x, y, z, r, h, gores = 16, rows = 7) {
  const g = group(parent, x, y, z);
  const skin = new Faces();
  const point = (i, t, b = 0) => {
    const angle = (i * Math.PI) / gores;
    const p = t * 1.478;
    const w = r * Math.cos(p) * (1 + 0.078 * Math.sin(2 * p) + b);
    return [w * Math.sin(angle), h * (Math.sin(p) + b * Math.sin(p) * 0.65), w * Math.cos(angle)];
  };
  for (let j = 0; j < rows; j++) {
    const lo = j / rows,
      hi = (j + 1) / rows;
    for (let i = 0; i < gores * 2; i++) {
      const pigment = verdigris[(Math.floor(i / 2) * 7 + j * 3 + Math.floor(j * i * 0.35)) % verdigris.length];
      skin.quad(pigment, point(i, lo, 0.01), point(i + 1, lo, 0.01), point(i + 1, hi), point(i, hi));
      if (j > 0)
        skin.quad(
          verdigris[5],
          point(i, lo, -0.014),
          point(i + 1, lo, -0.014),
          point(i + 1, lo, 0.01),
          point(i, lo, 0.01),
        );
      if (i % 2) continue;
      for (const s of [-1, 1]) {
        const p = i + s * 0.084;
        skin.quad(
          s > 0 ? 0x7b8972 : 0x486564,
          point(p, lo),
          point(i, lo, 0.038),
          point(i, hi, 0.038),
          point(p, hi),
          s > 0,
        );
      }
    }
  }
  skin.addTo(g);
  round(g, 0x243c3b, 0, 0, 0, r * 1.029, 0.054 * r, r * 1.013, gores * 2);
  markSurface(g, 'metal');
  round(g, 0x8b6539, 0, h * 0.986, 0, r * 0.148, h * 0.06, r * 0.102, gores);
  round(g, brass, 0, h * 1.086, 0, r * 0.079, h * 0.214, r * 0.023, 8);
}
