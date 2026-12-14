import { Faces } from './faces.mjs';
import { group } from './joinery.mjs';

const rind = [0x493425, 0x6c4630, 0x573a29, 0x704931, 0x684937, 0x865b39, 0x593b30];
const grain = [0xd69a55, 0xe8b86f, 0xc5884a, 0xe0ab68, 0xbb7d46];
const sides = 13;
const { cos, sin } = Math;

// X runs from the butt toward the crown. Keep the irregular perimeter
// shared between the last strip of bark and the exposed sapwood.
export function trunk(g, x, y, z, length, radius, seed, vertical = false) {
  const log = group(g, x, y, z);
  if (vertical) log.rotation.z = Math.PI / 2;
  const f = new Faces();
  const angle = (i) => (i * 2 * Math.PI) / sides + seed * 0.83;
  const point = (t, i, r = 1) => {
    const a = angle(i);
    const k = t * 0.5 + 0.5;
    const split = sin(i * 17.38 + seed) * 0.052 + cos(i * 7.1 + seed * 3) * 0.04;
    const outer = radius * (1 - 0.076 * k + split);
    const heart = (0.988 + 0.017 * sin(3 * a + seed) + 0.034 * cos(2 * a - seed)) * radius;
    const ring = r * (r === 1 ? outer : heart * (1 - 0.076 * k));
    return [
      t * length * 0.5,
      ring * cos(a) + radius * (1 - r) * 0.131 * sin(seed),
      ring * sin(a) + radius * ((1 - r) * 0.14 * cos(seed) + 0.054 * sin(Math.PI * k)),
    ];
  };
  let prev;
  for (let step = 0; step <= 4; step++) {
    const t = step * 0.5 - 1;
    const next = Array.from({ length: sides }, (_, i) => {
      const p = point(t, i);
      if (step > 0 && step < 4) {
        p[0] += length * 0.064 * sin(i * 36.31 + step * 7.66 + seed * 13);
        p[1] += radius * 0.026 * sin(i * 6.21 + step * 8.02 + seed * 18);
        p[2] += radius * 0.021 * cos(i * 5.76 + step * 3.7 + seed * 8);
      }
      return p;
    });
    if (prev)
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const c = rind[(3 * i + seed + (i % 3 === 1 ? Math.floor((step + i) * 0.37) : 0)) % rind.length];
        f.quad(c, prev[i], prev[j], next[j], next[i]);
        // Two narrow fissures sit on the actual triangles, even where
        // their apices bend away from a straight cylinder.
        const a = angle(i + 0.5),
          h = 0.0013;
        const mark = (p, q, r, u, v) =>
          [0, 1, 2].map(
            (k) => p[k] + u * (q[k] - p[k]) + v * (r[k] - p[k]) + (k === 1 ? h * cos(a) : k === 2 ? h * sin(a) : 0),
          );
        const q = (u, v) => mark(prev[i], prev[j], next[j], u, v);
        const r = (u, v) => mark(next[j], next[i], prev[i], u, v);
        const s = 0.146 + 0.093 * sin(seed + i * 21 + step);
        f.triangle(0x493425, q(0.68, 0.04), q(0.79, 0.04), q(0.056, 0.76 - s));
        if ((step + i) % 3) f.triangle(0x573a29, r(0.57, 0.089), r(0.736, 0.077), r(0.014, 0.81 - s));
      }
    prev = next;
  }
  for (const end of [-1, 1]) {
    const d = 0.046 * cos(end * 7 + seed * 5);
    const a = [1, 0.843 + d * 0.62, 0.73 + d, 0.652 + d, 0.392 - d, 0.31 - d];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      for (let k = 1; k < a.length; k++) {
        const c = k === 1 ? rind[(i + seed) % rind.length] : grain[k - 1];
        const p = (i, r) => point(end, i, r);
        f.quad(c, p(i, a[k - 1]), p(j, a[k - 1]), p(j, a[k]), p(i, a[k]), end < 0);
      }
      f.triangle(
        grain[0],
        point(end, end > 0 ? i : j, a.at(-1)),
        point(end, end > 0 ? j : i, a.at(-1)),
        point(end, 0, 0),
      );
    }
    // Fine angular drying checks in each cut end.
    for (let k = 0; k < 2; k++) {
      const theta = angle((seed * 3 + k * 5) % sides);
      const p = (d, b) => [end * (length * 0.5 + 0.0009), radius * d * cos(theta + b), radius * d * sin(theta + b)];
      const a = p(0.839, 0.028),
        b = p(0.79, -0.055),
        c = p(0.269 + 0.139 * k, -0.224);
      f.triangle(0x60422b, a, b, c);
      f.triangle(0x60422b, c, b, a);
    }
  }
  f.addTo(log);
  return log;
}

export function shavings(g, x, z, radius, count, seed) {
  const f = new Faces();
  for (let i = 0; i < count; i++) {
    const turn = i * 2.399 + seed;
    const d = radius * Math.sqrt(i / count);
    const xx = x + cos(turn) * d,
      zz = z + sin(turn) * d * 0.72;
    const phi = sin(i * 13.53) * 5.1;
    const point = (a, b, h) => [xx + cos(phi) * a - sin(phi) * b, 0.074 + h, zz + sin(phi) * a + cos(phi) * b];
    const w = 0.0037 + 0.0021 * cos(turn),
      l = 0.012 + 0.011 * sin(phi);
    f.quad(
      grain[i % grain.length],
      point(-l, -w, 0),
      point(-l, w, 0),
      point(l, w * 0.72, 0.006),
      point(l * 0.84, -w, 0.004),
    );
  }
  f.addTo(g);
}
