import { markSurface } from './finishes.mjs';
import { Faces } from './faces.mjs';
import { box, group, round } from './joinery.mjs';

export { paving } from './paving.mjs';
const brick = [0x965541, 0x714431, 0x8d5744, 0x895242, 0xa66a51, 0x925b45];

// A dark clay flue with a blackened mouth sits on the projecting cap.
export function stack(g, x, y, z) {
  const p = group(g, x, y, z);
  box(p, 0x4f3f36, 0, 0.326, 0, 0.243, 0.652, 0.25);
  for (let k = 0; k < 4; k++) {
    const f = new Faces();
    for (let i = 0; i < 8; i++) {
      const cut = 0.032 * Math.cos((k + i) * Math.PI),
        lo = i * 0.077,
        hi = lo + 0.071;
      for (const side of [-1, 1]) {
        const l = side < 0 ? -0.125 : cut + 0.003,
          r = side < 0 ? cut - 0.003 : 0.125;
        const c = brick[(k * 5 + i * 3 + side + 2) % brick.length];
        f.quad(c, [l, lo, 0.127], [r, lo, 0.127], [r, hi, 0.127], [l, hi, 0.127]);
      }
    }
    f.addTo(group(p, 0, 0, 0, (k * Math.PI) / 2));
  }
  box(p, 0x92786b, 0, 0.596, 0, 0.309, 0.061, 0.316);
  box(p, 0x685045, 0, 0.657, 0, 0.324, 0.065, 0.33);
  round(p, 0x81513d, 0, 0.749, 0, 0.133, 0.15, 0.124, 10);
  round(p, 0x633c31, 0, 0.824, 0, 0.142, 0.043, 0.14, 10);
  round(p, 0x201f1a, 0, 0.846, 0, 0.102, 0.005, 0.099, 10);
  markSurface(p, 'stone');
}

// Narrow mortar joints expose the body of the wall. Offset the courses
// below openings, where long vertical seams would stand out most.
const ashlar = [0xa79c8b, 0x938b80, 0xaca08e, 0xb0a492, 0x9c8e7c, 0x9b9285, 0xb9aa96, 0xb4ac9b];
export function masonry(root, width, z, y, height, columns, rows) {
  const f = new Faces();
  for (let row = 0; row < rows; row++) {
    const shift = (row % 2) * 0.5;
    for (let i = 0; i < columns + shift; i++) {
      const x0 = width * (Math.max(0, (i - shift) / columns) - 0.5) + 0.007;
      const x1 = width * (Math.min(1, (i + 1 - shift) / columns) - 0.5) - 0.007;
      const bottom = y + (row * height) / rows + 0.006,
        top = y + ((row + 1) * height) / rows - 0.006;
      const color = ashlar[(i * 3 + row * 5 + row * i * 2) % 8];
      const d = z + 0.013 + Math.sin(i * 34.791 + row * 52.048) * 0.006;
      f.quad(color, [x0, bottom, d], [x1, bottom, d], [x1, top, d - 0.005], [x0, top, d - 0.005]);
    }
  }
  f.addTo(root);
}

export function drum(root) {
  const f = new Faces();
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5,
      b = a + Math.PI / 5;
    const at = (v, y) => {
      const d = 0.476 - 0.0247 * y + 0.016;
      return [d * ((1 - v) * Math.sin(a) + v * Math.sin(b)), y, d * ((1 - v) * Math.cos(a) + v * Math.cos(b))];
    };
    for (let row = 0; row < 10; row++) {
      const y = 0.218 + 0.166 * row;
      const bottom = y + 0.006,
        top = y + 0.16;
      const cut = (u, v, j) =>
        f.quad(
          ashlar[(k * 5 + row * 3 + k * row * 2 + j * 3) % 8],
          at(u, bottom),
          at(v, bottom),
          at(v, top),
          at(u, top),
        );
      if (row % 2) {
        cut(0.013, 0.476, 0);
        cut(0.504, 0.987, 1);
      } else cut(0.013, 0.987, 0);
    }
  }
  f.addTo(root);
}

export function walk(g) {
  const f = new Faces();
  const count = 12,
    width = 3.17,
    block = width / count;
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      const x = (i - count / 2) * block,
        z = (j - count / 2) * block;
      if (x >= -0.88 && x + block <= 0.88 && z >= -1.17 && z + block < 0.24) continue;
      const h = 1.696 + 0.002 * Math.cos(i * 7.54 + j * 3.21);
      const v = x + block - 0.009,
        b = z + block - 0.008;
      f.quad(ashlar[(i * 7 + i * j * 2 + j * 3) % 8], [x, h, z], [x, h, b], [v, h, b], [v, h, z]);
    }
  }
  f.addTo(g);
}
