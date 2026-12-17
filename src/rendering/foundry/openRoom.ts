import { ShapeUtils, type Vector2 } from 'three';
import { Finish } from './surfaceTypes';
import type { SiteMesh, Point } from './SiteMesh';

// Find only real wall-to-wall spans of this section. A projecting wing
// or octagonal tower must not leave a joist hanging in empty space.
function spans(points: Vector2[], z: number) {
  const crossings: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    const sameSide = a.y < z === b.y < z;
    if (sameSide) continue;
    crossings.push(a.x + ((b.x - a.x) * (z - a.y)) / (b.y - a.y));
  }
  return crossings.sort((a, b) => a - b);
}

// Fit a roof frame only where rows of tile or thatch actually rise on
// both sides of the room. The future ridge supplies the upper bound.
function rafters(mesh: SiteMesh, members: [Point, Point][], level: number, unit: number) {
  if (members.length < 2) return false;
  const lo = Math.max(...members.map((t) => t[0][0])),
    hi = Math.min(...members.map((t) => t[1][0]));
  const width = hi - lo;
  if (width < 0.478 * unit) return false;
  const z0 = members[0][0][2],
    z1 = members.at(-1)![0][2];
  const { position: p, finish } = mesh.source.attributes;
  const middle = (lo + hi) / 2;
  let peak = 0,
    near = 0,
    far = 0;
  for (let i = 0; i < p.count; i++) {
    if (finish.getX(i) !== Finish.roof && finish.getX(i) !== Finish.bark) continue;
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    if (z < z0 - 0.163 * unit || z > z1 + 0.163 * unit || x < lo - 0.36 * unit || x > hi + 0.36 * unit) continue;
    if (Math.abs(y - level) < 0.219 * unit) {
      if (x < lo + 0.22 * width) near++;
      if (x > hi - 0.22 * width) far++;
    }
    if (Math.abs(x - middle) < width * 0.185) peak = Math.max(peak, y);
  }
  if (near < 2 || far < 2 || peak - level < 0.186 * unit || peak - level > width * 0.83) return false;
  const ridge = Math.min(peak - 0.058 * unit, level + width * 0.503);
  const section = 0.048 * unit;
  for (const [a, b] of members) {
    const z = a[2],
      apex: Point = [middle, ridge, z];
    mesh.beam(a, apex, section, section * 1.29, 0x733e1d);
    mesh.beam(b, apex, section, section * 1.29, 0x8f5024);
    mesh.beam([middle, a[1], z], apex, section * 0.8, section * 0.75, 0x563319);
  }
  mesh.beam([middle, ridge, z0 - 0.041 * unit], [middle, ridge, z1 + 0.041 * unit], section, section, 0x61381d);
  return true;
}

function joists(mesh: SiteMesh, points: Vector2[], level: number, start: number, depth: number, unit: number) {
  const count = Math.max(2, Math.ceil(depth / (0.328 * unit)));
  const members: [Point, Point][] = [];
  for (let i = 0; i < count; i++) {
    const z = start + (depth * (i + 0.5)) / count,
      ends = spans(points, z);
    for (let j = 0; j + 1 < ends.length; j += 2) {
      const a = ends[j] + 0.008 * unit,
        b = ends[j + 1] - 0.008 * unit;
      if (b - a < 0.19 * unit) continue;
      const y = level + 0.028 * unit;
      const left: Point = [a, y, z],
        right: Point = [b, y, z];
      mesh.beam(left, right, 0.041 * unit, 0.058 * unit, i % 2 ? 0x724126 : 0x89502d);
      members.push([left, right]);
    }
  }
  // Loose boards lie across the joists on one side while the opening is
  // still visible. At a narrow end both bearings must be inside the wall.
  if (members.length < 2 || rafters(mesh, members, level, unit)) return;
  const first = members[0],
    last = members.at(-1)!;
  const lo = Math.max(...members.map(([a]) => a[0])),
    hi = Math.min(...members.map(([, b]) => b[0]));
  const n = Math.min(3, Math.floor(((hi - lo) * 0.39) / (0.09 * unit)));
  const opposite = Math.round((lo + start) * 127) % 2 === 0;
  for (let i = 0; i < n; i++) {
    const x = (opposite ? hi : lo) + (opposite ? -1 : 1) * unit * (0.089 + i * 0.09),
      y = level + 0.074 * unit;
    mesh.beam(
      [x, y, first[0][2] - 0.05 * unit],
      [x, y, last[0][2] + (0.044 + 0.017 * i) * unit],
      0.085 * unit,
      0.034 * unit,
      [0xc6915b, 0xb9804c, 0xae7948][i],
    );
  }
}

// Finished models are closed shells. A cross section wide enough for a
// room gets two wall faces and a recessed floor beneath the temporary deck.
export function openRoom(
  mesh: SiteMesh,
  points: Vector2[],
  faces: number[][],
  level: number,
  unit: number,
  stone: boolean,
) {
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.y);
  const left = Math.min(...xs),
    back = Math.min(...zs);
  const w = Math.max(...xs) - left,
    d = Math.max(...zs) - back;
  const signedArea = ShapeUtils.area(points);
  if (Math.min(w, d) < 0.318 * unit || Math.abs(signedArea) < Math.max(w * d * 0.55, 0.146 * unit * unit)) return false;
  const x = left + w / 2,
    z = back + d / 2;
  const lip = Math.min(0.089 * unit, Math.min(w, d) * 0.194);
  const lower = Math.max(level * 0.22, level - Math.min(0.57 * unit, Math.min(w, d) * 0.46));
  const bottom = points.map((p) => {
    const u = x + (p.x - x) * (1 - (2 * lip) / w),
      v = z + (p.y - z) * (1 - (2 * lip) / d);
    return mesh.corner(u, lower, v, 0x5a321b, Finish.wood, 0, 173);
  });
  for (const [a, b, c] of faces) mesh.faces.push(bottom[c], bottom[b], bottom[a]);
  const fill = stone ? Finish.stone : Finish.wood;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const [a, b] = signedArea > 0 ? [j, i] : [i, j];
    const p = points[a],
      q = points[b];
    const colour = stone ? [0xa99879, 0xc1af94, 0xbca98d, 0xa59273][i % 4] : 0xaa7043;
    const u = mesh.corner(p.x, level, p.y, colour, fill);
    const v = mesh.corner(q.x, level, q.y, colour, fill);
    const edge = (k: number, y: number, value: number) =>
      mesh.corner(mesh.xyz[bottom[k] * 3], y, mesh.xyz[bottom[k] * 3 + 2], colour, fill, 0, value);
    mesh.quad(u, v, edge(b, level, 242), edge(a, level, 242));
    mesh.quad(edge(a, level, 188), edge(b, level, 188), edge(b, lower, 121), edge(a, lower, 121));
  }
  joists(mesh, points, level, back, d, unit);
  return true;
}
