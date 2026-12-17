import type { Point, SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';
import { support } from './damageDebris';

// A last sliver behind the roof is no help identifying the owner. Sum
// dyed area facing the isometric camera, stopping as soon as enough survives.
function visibleColours(mesh: SiteMesh, required: number): boolean {
  const { xyz: p, faces: f, stain } = mesh;
  for (let i = 0; i < f.length; i += 3) {
    const ink = stain[f[i]] + stain[f[i + 1]] + stain[f[i + 2]];
    if (!ink) continue;
    const a = f[i] * 3,
      b = f[i + 1] * 3,
      c = f[i + 2] * 3;
    const u = p[b] - p[a],
      v = p[b + 1] - p[a + 1],
      w = p[b + 2] - p[a + 2];
    const x = p[c] - p[a],
      y = p[c + 1] - p[a + 1],
      z = p[c + 2] - p[a + 2];
    const projection = (w - v) * x + (u - w) * y + (v - u) * z;
    required -= (Math.max(0, projection) * ink) / (6 * 255);
    if (required <= 0) return true;
  }
  return false;
}

// The upper mounting broke away. Lean the snapped staff against the
// debris and let the frayed cloth fold over the ground. Both the staff
// and hem sit on the remaining steps and masonry, including fallen tiles.
export function fallenColours(mesh: SiteMesh, width: number, depth: number, seed: number): void {
  const s = Math.min(width, depth);
  if (visibleColours(mesh, 0.003 * s * s)) return;
  const dye = mesh.source.attributes.heraldry;
  if (!dye.array.some((value) => value > 0)) return;

  const centre = width * (0.075 + 0.032 * (seed % 6));
  const foot = (x: number, z: number) => support(mesh.xyz, mesh.faces, x, z, s * 0.17);
  const dx = 0.227 * s,
    dz = -0.062 * s;
  const x = centre - dx / 2,
    z = depth * 0.456;
  const y = foot(x, z) + s * 0.005;
  const top = Math.max(y + 0.11 * s, foot(x + dx, z + dz) + 0.09 * s);
  const shaft = (t: number): Point => [x + t * dx, y + t * (top - y), z + t * dz];
  const rest = shaft(0.81);
  const back = rest[2] - 0.045 * s;
  const prop: Point = [rest[0] + 0.017 * s, foot(rest[0] + 0.017 * s, back), back];
  const folds = [0, 0.8, 0.6, 0.1, 0.9, 0.4, 1, 0.2, 0.6];
  const first = mesh.surface.length;
  for (let i = 0; i < folds.length; i++) {
    const fold = folds[i];
    const [u, v, w] = shaft(0.31 + i * 0.078);
    const end = w + (0.025 + 0.017 * fold) * s;
    const drop = (0.097 - 0.014 * (i % 3) - (i === 5 ? 0.036 : 0)) * s;
    const hem = Math.min(v - 0.008 * s, Math.max(foot(u, end) + 0.005 * s, v - drop));
    const shade = 157 + Math.round(fold * 90);
    mesh.corner(u, v, w + s * 0.004, 0xb09663, Finish.cloth, 230, shade);
    mesh.corner(u, v * 0.65 + hem * 0.35, w + s * (0.014 + 0.01 * fold), 0xb5a589, Finish.cloth, 250, shade);
    mesh.corner(u, hem, end, 0x462519, Finish.cloth, i % 3 === 1 ? 142 : 216, shade - 24);
    if (i === 0) continue;
    const a = first + (i - 1) * 3;
    mesh.quad(a, a + 1, a + 4, a + 3);
    mesh.quad(a + 1, a + 2, a + 5, a + 4);
  }
  mesh.beam(prop, rest, 0.026 * s, 0.026 * s, 0x3e2c1d);
  mesh.beam(shaft(0), shaft(1), 0.011 * s, 0.012 * s, 0x61381b);
  mesh.beam(shaft(0.89), shaft(0.93), 0.014 * s, 0.015 * s, 0xbf954c, Finish.gold);
}
