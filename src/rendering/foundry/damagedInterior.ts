import type { Point, SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';

// A broad cut opens into a room with a real wall thickness and a dark
// level floor. Use pairs of wall intersections to support torn beams.
// Dropped ends rest on the floor even when the opposite wall stands.
export function damagedInterior(
  m: SiteMesh,
  loop: number[],
  faces: number[][],
  scale: number,
  stone: boolean,
  signed: number,
) {
  const p = m.xyz,
    s = scale,
    skin = stone ? Finish.stone : Finish.wood;
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity,
    low = Infinity;
  for (const i of loop) {
    left = Math.min(left, p[3 * i]);
    right = Math.max(right, p[3 * i]);
    back = Math.min(back, p[3 * i + 2]);
    front = Math.max(front, p[3 * i + 2]);
    low = Math.min(low, p[3 * i + 1]);
  }
  const depth = front - back,
    width = right - left;
  const floor = Math.max(low * 0.41, low - s * 0.158);
  const inset = Math.min(0.03 * s, Math.min(width, depth) * 0.146);
  const xMid = (left + right) * 0.5,
    zMid = (front + back) * 0.5;
  const outer: number[] = [],
    rim: number[] = [],
    inner: number[] = [],
    bed: number[] = [];
  for (const i of loop) {
    const x = p[3 * i],
      y = p[3 * i + 1],
      z = p[3 * i + 2];
    const t = Math.sin((93 * x + 16 * z + 11 * y) / s);
    const u = x + ((xMid - x) * inset * 2) / width,
      v = z + ((zMid - z) * inset * 2) / depth;
    const top = Math.max(floor, y - (0.004 + 0.003 * t) * s);
    const color = stone ? (t > 0.1 ? 0xa18b70 : 0x796755) : t > 0.1 ? 0x8d5429 : 0x5a361e;
    outer.push(m.corner(x, y, z, color, skin, 0, 205));
    rim.push(m.corner(u, top, v, color, skin, 0, 197));
    inner.push(m.corner(u, top, v, stone ? 0x655242 : 0x57341e, skin, 0, 184));
    bed.push(m.corner(u, floor, v, 0x39291f, Finish.wood, 0, 138));
  }
  for (const [a, b, c] of faces) m.faces.push(bed[c], bed[b], bed[a]);
  for (let j = 0; j < loop.length; j++) {
    const k = (j + 1) % loop.length;
    const a = signed > 0 ? k : j,
      b = signed > 0 ? j : k;
    m.quad(outer[a], outer[b], rim[b], rim[a]);
    m.quad(inner[a], inner[b], bed[b], bed[a]);
  }
  if (Math.min(width, depth) < s * 0.15) return;
  const beam = Math.min(s * 0.019, width * 0.056);
  const count = Math.max(2, Math.ceil(depth / (0.103 * s)));
  for (let row = 0; row < count; row++) {
    const z = back + (depth * (row + 0.51)) / count;
    const spans: Point[] = [];
    for (let j = 0; j < inner.length; j++) {
      const a = 3 * inner[j],
        b = 3 * inner[(j + 1) % inner.length];
      if (p[a + 2] <= z === p[b + 2] <= z) continue;
      const t = (z - p[a + 2]) / (p[b + 2] - p[a + 2]);
      spans.push([p[a] + (p[b] - p[a]) * t, p[a + 1] + (p[b + 1] - p[a + 1]) * t, z]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    for (let j = 0; j + 1 < spans.length; j += 2) {
      const a = spans[j],
        b = spans[j + 1];
      const reach = b[0] - a[0];
      if (reach < 0.105 * s) continue;
      a[0] -= beam * 0.4;
      b[0] += beam * 0.4;
      const bottom = floor + beam * 0.54;
      a[1] = Math.max(bottom, a[1] - beam * 0.72);
      b[1] = Math.max(bottom, b[1] - beam * 0.64);
      if (row % 4 === 1) {
        const y = Math.min(a[1], b[1], bottom + 0.074 * s);
        a[1] = y;
        b[1] = y;
        m.beam(a, b, beam, beam * 1.15, 0x69391e);
      } else {
        const f = row % 2 ? 0.66 : 0.34;
        m.beam(a, [a[0] + f * reach, bottom, z + 0.013 * s], beam, beam * 1.24, 0x58301a);
        m.beam(b, [b[0] - (0.91 - f) * reach, bottom, z - 0.012 * s], beam * 0.92, beam * 1.19, 0x784124);
      }
    }
  }
}
