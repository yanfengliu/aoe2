import { Faces } from './faces.mjs';
import { blueSlate } from './tiles.mjs';
import { group, timber } from './joinery.mjs';

// Four tiled planes share the same curve at each hip. The long sides
// begin at a ridge, the short sides come to points under its two ends.
function pitch(parent, end, w, d, r, h, rows, gauge, inks) {
  const skin = new Faces();
  const span = (t) => (end ? d * t : r + (w - r) * t);
  const point = (u, t, offset = 0) => {
    const hip = r / w + (1 - r / w) * t;
    const y = h * ((1 - t) * (1 - 0.58 * t) + 0.211 * t * t * (hip * u) ** 4);
    return [u * span(t), y + offset, end ? hip * w : d * t];
  };
  const e = gauge * 0.129;
  const tile = (row, i, n) => {
    const a = Math.max(end ? 0.016 : 0, row / rows),
      b = (row + 1.018) / rows;
    const l = (2 * i) / n - 1,
      r = (2 * (i + 1)) / n - 1,
      half = (r - l) * 0.133;
    const tint = inks[(i * 7 + row * 5 + Math.floor(i * 0.317 * row)) % inks.length];
    const lift = e * (1 + 0.114 * Math.cos(i * 39.7 + row * 5.9));
    const p = point(l, b, lift),
      q = point(r, b, lift);
    skin.quad(tint, point(l, a), p, q, point(r, a));
    skin.quad(inks[5], p, point(l, b, -0.18 * e), point(r, b, -0.18 * e), q);
    if (i === 0) return;
    const crest = point(l, a, 0.823 * e),
      tip = point(l, b, 1.86 * e);
    const left = point(l - half, b, lift * 0.799),
      right = point(l + half, b, lift * 0.799);
    skin.quad(tint, point(l - half, a), left, tip, crest);
    skin.quad(tint, crest, tip, right, point(l + half, a));
    skin.triangle(inks[5], left, right, tip);
  };
  const n = Math.round((span(1) * 2) / gauge);
  for (let j = 0; j < rows; j++) {
    const count = Math.max(2, Math.round((span((j + 1) / rows) * 2) / gauge));
    for (let i = 0; i < count; i++) tile(j, i, count);
    const a = Math.max(end ? 0.007 : 0, j / rows),
      b = (j + 1) / rows;
    for (let i = 0; i < 8; i++) {
      const l = i / 4 - 1,
        r = l + 0.25;
      skin.quad(inks[5], point(l, a, -0.2 * e), point(l, b, -0.2 * e), point(r, b, -0.2 * e), point(r, a, -0.2 * e));
      skin.quad(
        0x563923,
        point(l, a, -0.2 * e),
        point(l, b, -0.2 * e),
        point(r, b, -0.2 * e),
        point(r, a, -0.2 * e),
        true,
      );
    }
    if (end) continue;
    for (const s of [-1, 1]) {
      const start = point(s, a, 1.06 * e),
        finish = point(s, b + 0.06 / rows, 1.06 * e);
      timber(parent, inks[j % 2 ? 2 : 1], start, finish, e * 3.6, e * 3.75);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = (i * 2) / n - 1,
      b = ((i + 1) * 2) / n - 1;
    skin.quad(0x503326, point(a, 1, 0), point(a, 1, -e * 3.4), point(b, 1, -e * 3.4), point(b, 1, 0));
    skin.quad(
      0xa06642,
      point(a, 1.006, -e * 2),
      point(a, 1.006, -e * 2.7),
      point(b, 1.006, -e * 2.7),
      point(b, 1.006, -e * 2),
    );
    if (i % 2 === 0) {
      const u = (a + b) / 2;
      timber(parent, 0x744029, point(u, 0.766, -e * 2.6), point(u, 1.008, -e * 3.1), e * 2.57);
    }
  }
  skin.addTo(parent);
}

export function sweptTiles(g, width, depth, rise, gauge = 0.106, inks = blueSlate) {
  const ridge = width * 0.231;
  const rows = Math.max(4, Math.round((Math.hypot(depth / 2, rise) / gauge) * 0.756));
  for (let i = 0; i < 4; i++) {
    pitch(group(g, 0, 0, 0, (i * Math.PI) / 2), i % 2, width * 0.5, depth * 0.5, ridge, rise, rows, gauge, inks);
  }
  const n = Math.ceil((2 * ridge) / gauge);
  const p = (u, y) => [u * (ridge + 0.43 * gauge), rise + y * gauge + gauge * 0.448 * u ** 6, 0];
  for (let i = 0; i < n; i++) {
    const a = (i * 2) / n - 1,
      b = ((i + 1.016) * 2) / n - 1;
    timber(g, inks[5], p(a, 0.086), p(b, 0.086), gauge * 0.642, gauge * 0.77);
    timber(g, inks[i % 2 ? 1 : 2], p(a, 0.438), p(b, 0.438), gauge * 0.359, gauge * 0.538);
  }
}
