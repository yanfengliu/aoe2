import { parish } from './abbey.mjs';
import { box, brass, group, round } from './joinery.mjs';
import { paving } from './masonry.mjs';
import { Faces } from './faces.mjs';
import { spire } from './spire.mjs';
import { hanging, lancet } from './tracery.mjs';

const stones = [0xc2b196, 0xc0ad93, 0xbaa78d, 0xcdbaa0, 0xaa9982, 0xc5b6a0];
// Span the short diagonal between each side aisle and the next tower.
// The end blocks continue into the drum and into the nave.
function passage(root, sx, sz) {
  const x = 0.875 * sx,
    z = 1.024 * sz;
  const dx = 1.735 * sx - x,
    dz = 1.567 * sz - z;
  const span = Math.hypot(dx, dz);
  const g = group(root, x, 0, z, -Math.atan2(dz, dx));
  const skin = new Faces();
  const end = span - 0.295,
    peak = 1.39;
  const underside = (t, side) => [end * t, 0.85 + 0.397 * Math.sqrt(Math.max(0, 4 * t * (1 - t))), side * 0.117];
  const top = (t, side) => [end * t, peak, side * 0.117];
  for (let i = 0; i < 7; i++) {
    const a = i / 7,
      b = (i + 1) / 7;
    for (const side of [-1, 1]) {
      skin.quad(stones[i % 6], underside(a, side), underside(b, side), top(b, side), top(a, side), side < 0);
    }
    skin.quad(0x786755, underside(a, -1), underside(b, -1), underside(b, 1), underside(a, 1));
  }
  skin.addTo(g);
  box(g, 0xbfb29d, end * 0.5, peak + 0.031, 0, end + 0.025, 0.074, 0.301);
}
function tower(root, sx, sz) {
  passage(root, sx, sz);
  const g = group(root, 1.735 * sx, 0, 1.567 * sz);
  const masonry = new Faces();
  const n = 8,
    half = Math.PI / n;
  const r = 0.398;
  round(g, 0x776855, 0, 1.416, 0, r - 0.011, 2.504, r - 0.011, n).rotation.y = half;
  for (let k = 0; k < n; k++) {
    const theta = k * 2 * half;
    const at = (u, y) => {
      const x = (u - 0.5) * r * 2 * Math.sin(half),
        z = r * Math.cos(half);
      return [Math.cos(theta) * x + Math.sin(theta) * z, y, Math.cos(theta) * z - Math.sin(theta) * x];
    };
    for (let row = 0; row < 18; row++) {
      const y = 0.166 + row * 0.139;
      const cut = (a, b, j) =>
        masonry.quad(
          stones[(row * 5 + row * k + k + j + 23) % 6],
          at(a, y),
          at(b, y),
          at(b, y + 0.134),
          at(a, y + 0.134),
        );
      if ((row + k) % 3 === 1) {
        cut(0.003, 0.486, 2);
        cut(0.508, 0.997, 0);
      } else cut(0.003, 0.997, 0);
    }
    if (k % 2) continue;
    const wall = group(g, 0, 0, 0, theta);
    // A narrow window below the upper balcony and a hanging panel
    // above, on the two sides away from the nave.
    const outward = (k === 0 && sz > 0) || (k === 2 && sx > 0) || (k === 4 && sz < 0) || (k === 6 && sx < 0);
    if (outward) {
      lancet(wall, 0, 1.147, 0.38, 0.137, 0.536);
      hanging(wall, 0, 2.425, 0.383, 0.237, 0.669);
    } else lancet(wall, 0, 2.039, 0.379, 0.147, 0.597);
  }
  masonry.addTo(g);
  for (const [y, r1, r2, depth, c] of [
    [0.26, 0.461, 0.445, 0.188, 0x86735d],
    [0.418, 0.443, 0.395, 0.134, 0xb7a487],
    [1.54, 0.409, 0.421, 0.055, 0xd5c5aa],
    [2.47, 0.405, 0.447, 0.109, 0xd8c9aa],
    [2.579, 0.441, 0.442, 0.104, 0xae9f87],
  ])
    round(g, c, 0, y, 0, r1, depth, r2, n).rotation.y = half;
  spire(g, 0, 2.703, 0, 0.495, 1.11, 0.031, n, 4);
  round(g, brass, 0, 3.89, 0, 0.045, 0.203, 0.005, 6);
}

export function cathedral() {
  const root = group();
  paving(root, 4.557, 4.251, true);
  const g = parish();
  // Work in chapel coordinates for the masonry. Scale and centre it once
  // inside the old footprint. Keep the original cross height and centre the entrance.
  g.position.set(-0.119, 0.174, 0.134);
  g.scale.set(1.19, (4.936 - 0.174) / 4.44, 1.164);
  root.add(g);
  const base = g.children[0];
  base.scale.z = 0.872;
  for (const x of [-1, 1]) for (const z of [-1, 1]) tower(root, x, z);
  // Two final treads continue the three low rises cut into the curb.
  box(root, stones[1], 0, 0.211, 1.834, 1.253, 0.078, 0.161);
  box(root, stones[0], 0, 0.2475, 1.696, 1.14, 0.147, 0.156);
  return root;
}
