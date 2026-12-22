// Original fractured quartz-hosted gold. Each row gives the foot (x,z),
// width, depth, crest height, strike, dip, and turn of the exposed seam.
// The same angular shoulders support the close and distant stone.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

const beds = {
  // Two inclined faces with a little scree lodged in their cleft.
  gold: [
    [-0.086, -0.027, 0.448, 0.422, 0.506, 0.3, 0.19, -0.45],
    [0.155, 0.044, 0.343, 0.357, 0.375, 0.58, 0.17, -0.21],
    [-0.234, 0.12, 0.265, 0.27, 0.218, 0.22, -0.13, 0.15],
    [0.145, -0.225, 0.264, 0.24, 0.217, -0.54, -0.25, 0.3],
    [-0.042, 0.234, 0.289, 0.201, 0.158, 0.41, 0.12, -0.41],
    [-0.153, -0.249, 0.29, 0.201, 0.223, -0.37, -0.11, 0.94],
  ],
  // A stepped shelf, rising toward one corner.
  goldVein: [
    [0.088, -0.044, 0.454, 0.41, 0.499, 0.88, -0.22, 0.27],
    [-0.169, -0.079, 0.38, 0.299, 0.334, 0.67, -0.12, 0.56],
    [-0.052, 0.148, 0.333, 0.337, 0.261, 1.12, -0.23, -0.06],
    [0.223, 0.131, 0.21, 0.274, 0.149, 1.74, 0.05, 0.53],
    [-0.237, 0.128, 0.226, 0.237, 0.16, 0.9, 0.14, 0.32],
    [0.069, -0.255, 0.271, 0.269, 0.243, -0.24, -0.19, -0.43],
  ],
  // A central boss broken off square, with lower splinters both sides.
  goldLode: [
    [0.012, 0.035, 0.447, 0.396, 0.489, -0.83, 0.11, 0.11],
    [-0.199, -0.068, 0.317, 0.308, 0.358, -0.92, -0.21, -0.18],
    [0.176, -0.113, 0.354, 0.301, 0.286, -0.33, 0.19, 0.31],
    [-0.145, 0.179, 0.276, 0.269, 0.186, -0.31, 0.11, 0.74],
    [0.215, 0.145, 0.248, 0.201, 0.159, -0.88, 0.22, -0.71],
    [0.015, -0.226, 0.26, 0.255, 0.187, -0.59, -0.13, -0.2],
  ],
};
export const lodes = Object.keys(beds);
const clamp = (x) => Math.max(0, Math.min(1, x));
const { cos, sin, abs, PI } = Math;

function variation(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A split follows each long edge, so every triangle sharing it agrees
// about both the position and the relief of the exposed patch.
function split(faces, random, relief) {
  const edges = new Map();
  function midpoint(a, b) {
    const key = [a.id, b.id].sort().join(',');
    if (edges.has(key)) return edges.get(key);
    const k = 0.37 + 0.26 * random();
    const p = a.p.clone().lerp(b.p, k);
    const lift = (0.04 + random()) * relief;
    p.x += lift * (random() - 0.5);
    p.z += lift * (random() - 0.5);
    if (p.y > 0) p.y += lift * (random() - 0.24);
    const m = { id: edges.size + faces.length * 3, p };
    if (a.band !== undefined) m.band = a.band + k * (b.band - a.band);
    edges.set(key, m);
    return m;
  }
  return faces.flatMap(([a, b, c]) => {
    const m = midpoint(a, b),
      n = midpoint(b, c),
      r = midpoint(c, a);
    return [
      [a, m, r],
      [m, b, n],
      [r, n, c],
      [m, n, r],
    ];
  });
}

function block(row, rank, seed, close) {
  const [x, z, width, depth, height, angle, dip] = row;
  const r = variation(seed);
  const sides = rank < 3 ? 6 : 5;
  let id = 0;
  function point(a, b, h) {
    a += dip * (h - 0.16);
    const p = new Vector3(
      x + a * width * cos(angle) - b * depth * sin(angle),
      h * height,
      z + a * width * sin(angle) + b * depth * cos(angle),
    );
    return { id: id++, p };
  }
  const base = point(0, 0, 0),
    crown = point(-0.046, 0.015, 0.955);
  const rings = [[], [], []];
  for (let k = 0; k < sides; k++) {
    const a = (2 * PI * (k + 0.14 + 0.2 * r())) / sides;
    const radius = 0.456 + 0.112 * r();
    // Split nearly flat facets off the side facing away from the dip.
    const u = cos(a) * radius,
      v = sin(a) * radius;
    const top = 0.846 + 0.155 * cos(a + 0.83) + 0.107 * (r() - 0.5);
    const toe = 0.71 + 0.2 * r(),
      lip = 0.53 + 0.32 * r();
    rings[0].push(point(u * toe, v * toe, 0));
    rings[1].push(point(u, v, 0.28 + 0.26 * r() + 0.1 * sin(a)));
    rings[2].push(point(u * lip, v * lip, top));
  }
  const faces = [];
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    faces.push([base, rings[0][j], rings[0][k]], [crown, rings[2][k], rings[2][j]]);
    for (let i = 0; i < 2; i++) {
      const a = rings[i][j],
        b = rings[i + 1][j],
        c = rings[i + 1][k],
        d = rings[i][k];
      if (r() > 0.5) faces.push([a, b, c], [a, c, d]);
      else faces.push([a, b, d], [b, c, d]);
    }
  }
  const common = rank < 2 ? split(faces, r, 0.047 * width) : faces;
  for (const face of common) for (const p of face) p.band ??= vein(p.p, row, seed, rank);
  if (!close) return common;
  const detail = split(common, r, 0.024 * width);
  return rank === 2 ? split(detail, r, 0.014 * width) : detail;
}

function vein(p, row, seed, rank) {
  const [cx, cz, w, d, h] = row;
  const a = row[5] + row[7] + 0.72 * sin(seed * 1.84);
  const x = (p.x - cx) / w,
    z = (p.z - cz) / d,
    y = p.y / h;
  const u = x * cos(a) + z * sin(a),
    v = z * cos(a) - x * sin(a);
  const warp = sin(11 * y + 3 * v + seed) + 0.43 * sin(17 * v + 9 * u + 3 * seed);
  const fold = sin(13 * v - 8 * y + 1.8 * seed);
  const fissure = u + (0.18 + 0.61 * cos(seed * 3.16)) * (y - 0.68) + 0.092 * warp + 0.052 * fold;
  const width = 0.128 + 0.065 * sin(8 * v - 7 * y + 0.45 * seed) + 0.025 * warp;
  const main = width - abs(fissure);
  const branch = 0.06 + 0.02 * fold - abs(0.59 * u + 0.75 * v + 0.49 * y - 0.368 + 0.078 * warp);
  return Math.max(main, branch) - (rank === 5 ? 0.102 : rank >= 3 ? 0.05 : 0) - 0.78 * Math.max(0, 0.33 - y);
}

function crack(face, values, visit) {
  const dark = [],
    light = [];
  for (let j = 0; j < 3; j++) {
    const k = (j + 1) % 3;
    const p = face[j].p,
      a = values[j],
      b = values[k];
    if (a <= 0) dark.push(p);
    if (a >= 0) light.push(p);
    if (a * b >= 0) continue;
    const join = p.clone().lerp(face[k].p, a / (a - b));
    join.fault = true;
    dark.push(join);
    light.push(join);
  }
  for (const run of [dark, light]) {
    for (let k = 2; k < run.length; k++) visit([run[0], run[k - 1], run[k]], run === light);
  }
}

// A freshly freed face is brighter than the oxidised material beneath it.
// Paint related facets as a group. The packed colour is decoded to linear
// before the renderer applies daylight, shadow and the metal response.
const wall = new Color(0x555251),
  feldspar = new Color(0xa19480);
const amber = new Color(0xe47b06),
  honey = new Color(0xffbf13),
  pale = new Color(0xffdc45);
const quartz = new Color(0xd7c599),
  fault = new Color(0x302826);
function pigment(p, rich, seed, chip) {
  const { x, y, z } = p;
  const bed = sin(36 * y - 9 * x + 14 * z + seed);
  const grain = sin(64 * x + 33 * z + 43 * y) * cos(95 * z - 27 * y - seed);
  const level = clamp(0.33 + y * 0.89 + 0.124 * bed + 0.13 * grain + chip);
  if (rich) {
    return amber
      .clone()
      .lerp(honey, clamp(1.58 * level - 0.17))
      .lerp(pale, clamp(2.64 * (level - 0.71)));
  }
  if (chip < -0.38) return fault.clone().lerp(wall, clamp(0.45 + grain));
  const weather = (p.fault ? 0.85 : 0.11) * (0.89 + grain);
  const white = sin(18 * x + 16 * z + 12 * y + 3 * seed) + 0.4 * grain;
  return wall
    .clone()
    .lerp(feldspar, level)
    .lerp(quartz, clamp((white - 0.73) * 1.42 * level + weather))
    .lerp(fault, clamp((-bed - 0.68) * 1.43));
}

// Seat each fragment along one axis at ground level.
function rubble(seed, close, add) {
  const r = variation(seed);
  for (let i = 0; i < (close ? 27 : 6); i++) {
    const a = i * 2.39996 + seed * 0.917;
    const span = 0.265 + 0.12 * r();
    const x = span * cos(a),
      z = span * sin(a);
    const w = (0.036 + 0.025 * r()) * (i < 6 ? 1 : 0.5);
    const top = new Vector3(x - 0.22 * w, 1.22 * w, z + 0.13 * w);
    const foot = new Vector3(x, 0, z);
    const points = [];
    for (let j = 0; j < 4; j++) {
      const b = a + (PI / 2) * j,
        size = w * (0.73 + 0.43 * r());
      points.push(new Vector3(x + size * cos(b), j % 2 === 0 ? 0.26 * w : 0, z + size * sin(b)));
    }
    for (let j = 0; j < 4; j++) {
      const p = points[j],
        q = points[(j + 1) % 4];
      add([top, q, p], i % 7 === 1 && j !== 3, r() - 0.61);
      add([foot, p, q], false, -0.29);
    }
  }
}

export function nativeGold(id, close) {
  const points = [],
    colors = [];
  const seed = 4281 + 1543 * lodes.indexOf(id);
  const sides = new Vector3(),
    across = new Vector3();
  const add = (face, rich, shine) => {
    for (const p of face) {
      points.push(p.x, p.y, p.z);
      colors.push(...pigment(p, rich, seed, shine).toArray());
    }
  };
  for (const [rank, row] of beds[id].entries()) {
    const key = seed + 97831 * rank;
    const r = variation(key + 717);
    for (const face of block(row, rank, key, close)) {
      const values = face.map(({ p, band }) => {
        const d = close ? 0.59 * band + 0.41 * vein(p, row, key, rank) : band;
        if (abs(d) < 0.003) {
          p.fault = true;
          return 0;
        }
        return d;
      });
      crack(face, values, (tri, rich) => {
        const tone = rich ? (r() - 0.5) * 0.52 : 0;
        if (close && !rich) {
          // Recess the host on one side of the seam. Each join splits
          // toward an inset point and leaves the outer edges untouched.
          const line = tri.findIndex((p, i) => p.fault && tri[(i + 1) % 3].fault);
          if (line >= 0) {
            const a = tri[line],
              b = tri[(line + 1) % 3],
              c = tri[(line + 2) % 3];
            const normal = sides.subVectors(b, a).cross(across.subVectors(c, a));
            const length = a.distanceTo(b);
            const depth = normal.length() / length;
            if (length > 0.008 && depth > 0.006 && a.y > 0.035 && b.y > 0.035) {
              const fracture = sin(seed + 41 * a.y + 89 * b.z - 35 * a.x);
              const inset = a
                .clone()
                .lerp(b, 0.5 + 0.139 * fracture)
                .lerp(c, 0.27 + 0.128 * fracture);
              inset.addScaledVector(normal.normalize(), -Math.min(0.006, depth * 0.112));
              add([a, b, inset], false, -0.64 + 0.19 * fracture);
              add([b, c, inset], false, 0);
              add([c, a, inset], false, 0);
              return;
            }
          }
        }
        if (!close || !rich) {
          add(tri, rich, tone);
          return;
        }
        const [a, b, c] = tri;
        const normal = sides.subVectors(b, a).cross(across.subVectors(c, a));
        const scale = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        const relief = Math.min(0.012, ((0.06 + r() * 0.18) * normal.length()) / scale);
        if (relief < 0.0028) {
          add(tri, true, tone);
          return;
        }
        const tip = a
          .clone()
          .add(b)
          .add(c)
          .multiplyScalar(1 / 3)
          .addScaledVector(normal.normalize(), relief);
        add([a, b, tip], true, tone - 0.104);
        add([b, c, tip], true, tone + 0.14);
        add([c, a, tip], true, tone);
      });
    }
  }
  rubble(seed, close, add);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i));
  g.computeBoundingBox();
  return g;
}
