import type { Point, SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';

// The bake can no longer tell us where to put fire once the roof is gone.
// Sample actual upward faces at upload. Prefer scorched edges and visible
// ledges, then spread the other seats over different parts of the wreck.
export function findFireSeats(mesh: SiteMesh, scale: number): Point[] {
  const p = mesh.xyz,
    f = mesh.faces;
  const seats: Point[] = [];
  for (let n = 0; n < 3; n++) {
    let best = -Infinity,
      bestIndex = -1;
    for (let i = 0; i < f.length; i += 3) {
      const a = 3 * f[i],
        b = 3 * f[i + 1],
        c = 3 * f[i + 2];
      const kind = mesh.surface[f[i]];
      if (kind === Finish.cloth || kind === Finish.gold) continue;
      const area = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
      if (area < 0.000002 * scale * scale) continue;
      const x = (p[a] + p[b] + p[c]) / 3,
        y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3,
        z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
      let spread = 1;
      for (const [u, v, w] of seats) {
        const dx = x - u,
          dz = z - w,
          dy = y - v;
        const separation = (dx * dx + dz * dz + dy * dy * 0.18) / (scale * scale);
        spread = Math.min(spread, separation);
      }
      if (spread < 1e-8) continue;
      const shade = (mesh.shade[f[i]] + mesh.shade[f[i + 1]] + mesh.shade[f[i + 2]]) / 765;
      const score =
        (0.62 * y + 0.27 * (x + z)) / scale +
        0.38 * (1 - shade) +
        0.095 * Math.min(1, area / (0.001 * scale * scale)) +
        Math.min(0.52, spread * 4);
      if (score > best) {
        best = score;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) break;
    const a = f[bestIndex] * 3,
      b = f[bestIndex + 1] * 3,
      c = f[bestIndex + 2] * 3;
    seats.push([(p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3]);
  }
  return seats;
}

// Highest footing or step below a fallen stone. Ignore any overhanging
// roof and the debris added later during this pass.
export function support(p: number[], f: number[], x: number, z: number, cap: number): number {
  let floor = 0;
  for (let j = 0; j < f.length; j += 3) {
    const a = f[j] * 3,
      b = f[j + 1] * 3,
      c = f[j + 2] * 3;
    const dx = p[b] - p[a],
      dz = p[b + 2] - p[a + 2],
      ex = p[c] - p[a],
      ez = p[c + 2] - p[a + 2];
    const det = dx * ez - dz * ex;
    if (det >= -1e-10) continue;
    const u = ((x - p[a]) * ez - (z - p[a + 2]) * ex) / det,
      v = ((z - p[a + 2]) * dx - (x - p[a]) * dz) / det;
    if (u >= 0 && v >= 0 && u + v <= 1) {
      const h = p[a + 1] * (1 - u - v) + p[b + 1] * u + p[c + 1] * v;
      if (h <= cap) floor = Math.max(h, floor);
    }
  }
  return floor;
}

export function dropRubble(mesh: SiteMesh, w: number, d: number, seed: number, severity: number, right: boolean): void {
  // The roof and upper storeys never support ground debris. Find the
  // candidate triangles once and share them among all the fragments.
  const s = Math.min(Math.max(w, d), Math.min(w, d) * 1.43),
    cap = 0.118 * s;
  const p = mesh.xyz,
    f = mesh.faces,
    footing: number[] = [];
  for (let j = 0; j < f.length; j += 3) {
    const a = f[j],
      b = f[j + 1],
      c = f[j + 2];
    if (p[3 * a + 1] > cap && p[3 * b + 1] > cap && p[3 * c + 1] > cap) continue;
    const det =
      (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]);
    if (det < -1e-10) footing.push(a, b, c);
  }
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let n = 0; n < severity * 4; n++) {
    // Keep each old fragment as the pile grows. One group spills out
    // onto the front steps. A second runs down the side of the lot.
    const side = n % 4 === 2;
    const hand = right ? 1 : -1;
    const along = (side ? 0.4 + 0.084 * rand() : 0.23 + (rand() - 0.5) * 0.48) * w;
    const across = (side ? 0.15 + (rand() - 0.5) * 0.51 : 0.394 + 0.094 * rand()) * d;
    const r = (0.014 + 0.026 * rand()) * s * (1 - 0.27 * (n % 2));
    // The picking mesh includes these pieces. Leave room for their
    // outer corners before sampling the ground, especially on thin walls.
    const x = hand * Math.min(along, w / 2 - r);
    const z = Math.min(across, d / 2 - r);
    const y = support(p, footing, x, z, cap);
    if (n % 6 === 4) {
      const length = r * (1.52 + 2 * rand());
      const endX = x + length * (x > 0 ? -1 : 1),
        endZ = z - length * 0.54;
      const rest = support(p, footing, endX, endZ, cap);
      mesh.beam(
        [x, y + r * 0.18, z],
        [endX, rest + r * 0.22, endZ],
        r * 0.49,
        r * 0.51,
        n % 12 === 4 ? 0x542e18 : 0x31251c,
      );
      continue;
    }
    const first = mesh.surface.length;
    const tile = n % 5 === 1;
    const colour = tile ? 0x9a4d2c : n % 3 === 1 ? 0x584638 : n % 3 === 2 ? 0x937960 : 0x746457;
    const finish = tile ? Finish.roof : Finish.stone;
    const phase = rand() * Math.PI;
    const h = (tile ? 0.21 : 0.65 + rand() * 0.75) * r;
    for (let j = 0; j < 5; j++) {
      const a = phase - (j * 2 * Math.PI) / 5,
        radius = r * (0.72 + 0.28 * rand());
      const dx = radius * Math.cos(a),
        dz = radius * Math.sin(a);
      mesh.corner(x + dx, Math.max(0, y - 0.25 * r), z + dz, colour, finish, 0, 98);
      mesh.corner(
        x + 0.73 * dx,
        y + h * (0.53 + 0.54 * rand()),
        z + 0.6 * dz,
        colour,
        finish,
        0,
        201 + Math.round(38 * rand()),
      );
    }
    for (let j = 0; j < 5; j++) {
      const a = first + 2 * j,
        b = first + 2 * ((j + 1) % 5);
      mesh.quad(a, b, b + 1, a + 1);
      if (j > 0 && j < 4) mesh.faces.push(first + 1, a + 1, b + 1);
    }
  }
}
