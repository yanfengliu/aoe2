import type { Point, SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';

// A wall has no front yard. When a breach takes the badge with it, catch
// the ripped colours on the surviving parapet or pile of broken masonry.
// The front of the mesh is visible in both quarter turns of a gate.
export function snagColours(mesh: SiteMesh, depth: number, height: number, seed: number) {
  const { xyz: p, faces: f } = mesh;
  let best = -Infinity;
  let support: Point | undefined;
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i] * 3,
      b = f[i + 1] * 3,
      c = f[i + 2] * 3;
    if (mesh.surface[f[i]] === Finish.cloth || mesh.stain[f[i]]) continue;
    // Only rest the broken staff on a real, upward facing triangle.
    const area = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
    if (area < 0.000003) continue;
    const x = (p[a] + p[b] + p[c]) / 3,
      y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3,
      z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
    if (Math.abs(x) > 0.45 || Math.abs(z) > depth * 0.41 || y > height - 0.19) continue;
    const score = y + 1.25 * z + Math.min(0.08, 8 * area);
    if (score > best) {
      support = [x, y, z];
      best = score;
    }
  }
  if (!support) return false;
  const [x, y, z] = support;
  const side = x > 0 ? -1 : 1;
  const base: Point = [x, y, z],
    tip: Point = [x + side * 0.068, y + 0.174, z + 0.018];
  const knot: Point = [x + side * 0.058, y + 0.148, z + 0.015];
  mesh.beam(base, tip, 0.011, 0.012, 0x6d4127);
  mesh.beam(knot, [knot[0] + side * 0.175, knot[1] - 0.03, knot[2]], 0.009, 0.009, 0x886138);
  mesh.beam(knot, tip, 0.012, 0.013, 0xcaa25d, Finish.gold);
  const start = mesh.stain.length;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const crease = 0.5 + 0.5 * Math.sin(2.6 * i + seed);
    const u = knot[0] + side * t * 0.169,
      v = knot[1] - t * 0.03,
      w = knot[2];
    const length = 0.111 - 0.02 * crease - (i === 6 ? 0.04 : 0);
    mesh.corner(u, v, w + 0.006, 0xbc9157, Finish.cloth, 211, 220);
    mesh.corner(
      u - side * 0.003,
      v - 0.049,
      w + 0.011 + 0.008 * crease,
      0x765336,
      Finish.cloth,
      250,
      158 + 88 * crease,
    );
    mesh.corner(
      u - side * 0.009,
      v - length,
      w + 0.006 + 0.012 * crease,
      0x4c3019,
      Finish.cloth,
      223,
      135 + 80 * crease,
    );
    if (!i) continue;
    for (let j = 0; j < 2; j++) {
      const a = start + (i - 1) * 3 + j;
      if (side === 1) mesh.quad(a, a + 1, a + 4, a + 3);
      else mesh.quad(a + 3, a + 4, a + 1, a);
    }
  }
  return true;
}
