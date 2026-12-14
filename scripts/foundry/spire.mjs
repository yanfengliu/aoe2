import { Faces } from './faces.mjs';
import { brass, group, round, slate } from './joinery.mjs';

import { blueSlate } from './tiles.mjs';

// Lay courses on the faces of an octagonal roof. Each split slate overhangs
// the next row. Follow the hip with a folded metal strip from eave to cap.
export function spire(g, x, y, z, radius, rise, tip, n = 8, rows = 5, courses = blueSlate) {
  const roof = group(g, x, y, z);
  const slatework = new Faces();
  const lip = radius * 0.014;
  const at = (a, r, h) => [r * Math.sin(a), h, r * Math.cos(a)];
  const step = (Math.PI * 2) / n;
  const course = (t) => radius * (1 - t) + t * tip - radius * 0.071 * Math.sin(Math.PI * t);
  for (let k = 0; k < n; k++) {
    const a = k * step,
      b = a + step;
    const point = (t, f, lift = 0) => {
      const u = at(a, course(t), t * rise + lift);
      const v = at(b, course(t), t * rise + lift);
      return u.map((c, i) => c + (v[i] - c) * f);
    };
    for (let row = 0; row < rows; row++) {
      const bottom = row / rows,
        top = (row + 1) / rows;
      const count = Math.max(1, Math.ceil((course(bottom) * step) / 0.108));
      const shift = row % 2 && count > 1 ? 0.5 : 0;
      for (let col = 0; col < count + shift; col++) {
        const left = Math.max(0, (col - shift) / count);
        const right = Math.min(1, (col + 1 - shift) / count);
        const tint = courses[(k * 13 + row * 3 + col * 5) % courses.length];
        const toe = lip * (0.926 + 0.273 * Math.cos(col * 4.856 + row * 3.31 + k * 5.848));
        const p = point(bottom, left, toe),
          q = point(bottom, right, toe * 0.935);
        slatework.quad(tint, p, q, point(top, right), point(top, left));
        slatework.quad(0x2f2d2b, point(bottom, left, -lip), point(bottom, right, -lip), q, p);
      }
      const ridge = (t) => at(a, course(t) + lip * 0.92, t * rise + lip);
      const shoulder = (t, angle) => at(angle, course(t) - lip * 0.259, t * rise + lip * 1.23);
      for (const sign of [-1, 1]) {
        const offset = a + sign * step * 0.039;
        slatework.quad(0x656361, ridge(bottom), shoulder(bottom, offset), shoulder(top, offset), ridge(top), sign < 0);
      }
    }
  }
  slatework.addTo(roof);
  round(roof, 0x432d24, 0, -0.032, 0, radius * 0.968, 0.052, radius, n);
  round(roof, slate, 0, -0.068, 0, radius * 0.902, 0.035, radius * 0.933, n);
  round(roof, tip > radius * 0.5 ? 0x452d20 : brass, 0, rise, 0, tip + lip * 1.47, 0.055, tip + lip * 1.22, n);
}
