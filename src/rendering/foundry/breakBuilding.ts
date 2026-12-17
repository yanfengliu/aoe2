import type { BufferGeometry } from 'three';
import { artwork, type ArtworkId } from './artwork';
import type { ConstructionStage } from './constructionStage';
import { fallenColours } from './fallenColours';
import { wallPiece } from './buildingScale';
import { snagColours } from './wallColours';
import { BrokenEdges } from './brokenEdges';
import { refineBuilding } from './refineBuilding';
import { SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';
import { dropRubble, findFireSeats } from './damageDebris';

// Shared fractions of the material above the plinth. Rank a fixed
// fracture field on the dressed mesh: every deeper cut extends the same
// breach. Towers, walls and low dwellings have very different profiles.
const losses = [0, 0.024, 0.066, 0.123, 0.192, 0.27, 0.336, 0.445, 0.58, 0.745];

export function breakBuilding(
  geometry: BufferGeometry,
  key: ArtworkId,
  stage: ConstructionStage,
  fittings?: (mesh: SiteMesh) => void,
): number[][] {
  const severity = stage.damage ?? 0;
  if (!severity) return [];
  const [w, h, d] = artwork[key].size,
    scale = Math.max(w, d);
  refineBuilding(geometry, scale);
  const mesh = new SiteMesh(geometry),
    seam = new BrokenEdges(mesh, scale);
  const { position: p, finish } = geometry.attributes,
    tris = geometry.index!.array;
  const risk = new Float64Array(p.count),
    ranked = new Float64Array(p.count);
  let n = 0;
  const roof = h * stage.course,
    build = Math.max(roof, scale * 0.19);
  let seed = 39;
  for (const ch of key) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const right = seed % 3 !== 0;
  // A frontal bite, a smaller damaged shoulder and short irregular
  // changes along the edge. The field increases vertically so nothing
  // can survive directly above a hole in its support.
  const centreX = right ? 0.21 : -0.19,
    centreZ = 0.21 + (seed % 5) * 0.027;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w,
      y = p.getY(i) / build,
      z = p.getZ(i) / d;
    const r = Math.hypot(x - centreX, z - centreZ);
    const next = Math.hypot(x + centreX, z - 0.11);
    const noise =
      0.042 * Math.sin(36 * x + 17 * z) + 0.029 * Math.sin(55 * z - 28 * x) + 0.019 * Math.sin(67 * x + 76 * z);
    const height = y + Math.max(0, 0.66 - r) * 1.02 + Math.max(0, 0.41 - next) * 0.49 + noise;
    risk[i] = y < 0.045 ? -0.25 : height;
    if (y > 0.055 && finish.getX(i) !== Finish.cloth && finish.getX(i) !== Finish.gold) ranked[n++] = height;
  }
  if (!n) return [];
  ranked.subarray(0, n).sort();
  const limit = ranked[Math.floor((n - 1) * (1 - losses[severity]))] - 0.000001;
  const inside = new Map<number, number>(),
    edges = new Map<number, number>();
  const darken = (v: number, amount: number) => {
    if (amount <= 0) return;
    const material = mesh.surface[v],
      coal = material === Finish.stone ? 0.73 : 0.92;
    const t = amount * coal;
    mesh.pigment[v * 3] *= 1 - t * 0.88;
    mesh.pigment[v * 3 + 1] *= 1 - t * 0.98;
    mesh.pigment[v * 3 + 2] *= 1 - t;
    mesh.shade[v] = Math.round(mesh.shade[v] * (1 - 0.36 * amount));
    mesh.stain[v] = Math.round(mesh.stain[v] * (1 - 0.72 * amount));
  };
  const copy = (v: number) => {
    const prior = mesh.surface.length;
    const a = mesh.copy(v);
    if (a === prior) {
      const distance = limit - risk[v],
        strength = 0.15 + 0.084 * severity;
      const edge = Math.max(0, 1 - distance / (0.105 + 0.022 * severity));
      darken(a, Math.min(1, strength * (edge + 0.017 * severity * Math.max(0, risk[v]))));
    }
    return a;
  };
  const crossing = (a: number, b: number) => {
    // Always interpolate from the survivor, so a shared edge gives
    // identical coordinates and a consistent swatch on both triangles.
    if (risk[a] > limit) {
      const swap = b;
      b = a;
      a = swap;
    }
    const uid = a * 65536 + b;
    const cached = edges.get(uid);
    if (cached !== undefined) return cached;
    const t = (limit - risk[a]) / (risk[b] - risk[a]);
    const x = p.getX(a) * (1 - t) + p.getX(b) * t,
      z = p.getZ(a) * (1 - t) + p.getZ(b) * t;
    const lip = (0.004 + 0.001 * severity) * scale * Math.sin((83 * x - 97 * z) / scale) * 4 * t * (1 - t);
    const y = p.getY(a) * (1 - t) + p.getY(b) * t;
    const v = mesh.edge(a, x, Math.max(0, y + lip), z);
    darken(v, 0.52 + 0.05 * severity);
    edges.set(uid, v);
    return v;
  };
  const lining = (id: number) => {
    const prev = inside.get(id);
    if (prev !== undefined) return prev;
    const j = id * 3;
    const v = mesh.corner(mesh.xyz[j], mesh.xyz[j + 1], mesh.xyz[j + 2], 0x412b1d, Finish.wood, 0, 151);
    inside.set(id, v);
    return v;
  };
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i],
      b = tris[i + 1],
      c = tris[i + 2];
    const x = risk[a] <= limit,
      y = risk[b] <= limit,
      z = risk[c] <= limit;
    if (!x && !y && !z) continue;
    if (x && y && z) {
      mesh.faces.push(copy(a), copy(b), copy(c));
      continue;
    }
    const single = x === y ? 2 : x === z ? 1 : 0;
    const u = tris[i + single],
      v = tris[i + ((single + 1) % 3)],
      q = tris[i + ((single + 2) % 3)];
    const j = crossing(u, v),
      k = crossing(u, q);
    seam.join(j, k);
    const top = finish.getX(u),
      sheet = top === Finish.roof || top === Finish.bark || top === Finish.wood;
    if (risk[u] <= limit) {
      const l = copy(u);
      mesh.faces.push(l, j, k);
      if (sheet) mesh.faces.push(lining(k), lining(j), lining(l));
    } else {
      const l = copy(v),
        r = copy(q);
      mesh.quad(j, l, r, k);
      if (sheet) mesh.quad(lining(k), lining(r), lining(l), lining(j));
    }
  }
  seam.close();
  const seats = severity >= 6 && stage.course === 1 ? findFireSeats(mesh, scale) : [];
  if (key !== 'fishTrap' && key !== 'dock') dropRubble(mesh, w, d, seed, severity, right);
  if (stage.course === 1 && severity >= 6 && key !== 'stonePlain') {
    if (!wallPiece(key) || !snagColours(mesh, d, h, seed)) fallenColours(mesh, w, d, seed);
  }
  fittings?.(mesh);
  mesh.write();
  return seats;
}
