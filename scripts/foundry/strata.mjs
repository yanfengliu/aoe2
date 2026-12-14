import * as T from 'three';

const { sin, cos, abs, min, max } = Math;
const clamp = (x) => max(0, min(1, x));
const stoneFinish = new T.MeshStandardMaterial({ vertexColors: true });

// Tessellate before erosion. Every split on a shared edge uses the
// same samples, including at UV seams in the original boulder.
function triangles(source, n, emit) {
  const g = source.geometry;
  const { position } = g.attributes;
  const bounds = g.boundingBox;
  const point = (i) =>
    bounds
      .getParameter(new T.Vector3().fromBufferAttribute(position, i), new T.Vector3())
      .sub(new T.Vector3(0.5, 0, 0.5));
  for (let t = 0; t < position.count; t += 3) {
    const a = point(t),
      b = point(t + 1),
      c = point(t + 2);
    const at = (i, j) =>
      a
        .clone()
        .multiplyScalar((n - i - j) / n)
        .addScaledVector(b, i / n)
        .addScaledVector(c, j / n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n - i; j++) {
        const r = at(i + 1, j),
          q = at(i, j + 1);
        emit(at(i, j), r, q);
        if (i + j < n - 1) emit(q, r, at(i + 1, j + 1));
      }
  }
}

function fracture(point, seed, lean, metal, thin) {
  const { x, y, z } = point;
  const bed = 0.78 * y + 0.215 * x + 0.139 * z + 0.031 * sin(15 * x + 7 * z + seed);
  const split = sin(19 * bed + seed) + 0.4 * sin(13 * z + 5 * x - seed);
  const grit = cos(43 * x + 5 * z + seed) * sin(17 * y + 26 * z);
  const fold = cos(seed * 3.1),
    dip = sin(seed * 3.1);
  // Tip the exposed facets. Avoid a uniformly level, white crown.
  const top = 0.94 + 0.23 * x * fold - 0.21 * z * dip + 0.052 * split + 0.023 * grit;
  // The source vertex also belongs to adjacent subtriangles.
  const p = new T.Vector3(
    x + lean * y + 0.023 * split + 0.009 * grit,
    y * top,
    z + 0.018 * cos(seed + 17 * bed) + 0.009 * grit,
  );
  // A fault cuts down from the top, across the slope and into a
  // different bed. Vary the vein width even over a single facet.
  const course = metal
    ? x * fold + z * dip + 0.213 * (y - 0.76) + 0.087 * sin(seed + 14 * bed) + 0.052 * grit
    : bed - 0.489 - 0.14 * fold + 0.024 * grit;
  const width = metal
    ? (0.078 + 0.045 * sin(13 * z - 7 * x + seed) + 0.035 * split) * (thin ? 0.72 : 1)
    : 0.027 + 0.012 * split;
  return { p, band: course / max(0.011, width) };
}

// A boundary is one shared line in 3D. Both sides of a seam use the
// exact same vertices and can take different pigments and finishes.
function cut(loop, level) {
  const lo = [],
    hi = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i],
      b = loop[(i + 1) % loop.length];
    if (a.band <= level) lo.push(a);
    if (a.band >= level) hi.push(a);
    if ((a.band - level) * (b.band - level) >= 0) continue;
    const k = (level - a.band) / (b.band - a.band);
    const edge = { p: a.p.clone().lerp(b.p, k), band: level };
    lo.push(edge);
    hi.push(edge);
  }
  return [lo, hi];
}

function pigment({ p: { x, y, z } }, kind, metal, seed) {
  const stratum = 0.5 + 0.5 * sin(26 * y + 6 * x + 4 * z + seed + 0.93 * cos(x * 31 + 3 * z));
  const grain = 0.5 + 0.5 * cos(79 * x - 61 * y + 46 * z + seed) * sin(59 * z + 52 * x);
  const f = clamp(0.48 * y + 0.23 * stratum + 0.29 * grain + 0.047 * sin(seed + 69 * y));
  if (kind === 'vein' && metal) {
    return new T.Color(0xea7e09).lerp(new T.Color(0xffc909), clamp(f * 1.41 - 0.31));
  }
  const color = metal
    ? new T.Color(0x443e3c).lerp(new T.Color(0x968572), f)
    : new T.Color(0x434954).lerp(new T.Color(0xc0c6c9), f);
  if (kind === 'rift') return color.multiplyScalar(0.47);
  if (kind === 'vein') return color.lerp(new T.Color(0x606770), 0.83).multiplyScalar(0.72 + 0.8 * stratum);
  if (kind === 'lip') return color.lerp(new T.Color(metal ? 0xee9924 : 0xe3e0cc), 0.41);
  return color.multiplyScalar(0.793 + 0.283 * stratum + 0.1 * grain);
}

export function weathered(source, seed, lean, metal, near, rank) {
  const points = [],
    tint = [];
  const samples = [];
  const tri = new T.Triangle();
  function surface(loop, kind) {
    for (let i = 2; i < loop.length; i++) {
      const vertices = [loop[0], loop[i - 1], loop[i]];
      tri.set(...vertices.map((v) => v.p));
      if (tri.getArea() < 1e-12) continue;
      if (kind === 'vein' && metal) {
        const spot = tri.getMidpoint(new T.Vector3());
        if (spot.y > 0.37) samples.push(spot);
      }
      for (const v of vertices) {
        points.push(...v.p.toArray());
        tint.push(...pigment(v, kind, metal, seed).toArray());
      }
    }
  }
  const cuts = near
    ? [
        [-1.36, 'rock'],
        [-1, 'rift'],
        [1, 'vein'],
        [1.29, 'lip'],
      ]
    : [
        [-1, 'rock'],
        [1, 'vein'],
      ];
  triangles(source, near ? 3 : 1, (a, b, c) => {
    let rest = [a, b, c].map((p) => fracture(p, seed, lean, metal, rank > 0));
    if (near || rank < (metal ? 3 : 2)) {
      // Very thin slivers at the edge of a seam would round back onto
      // their endpoint in the 16-bit pack. Snap the scalar before any
      // split so both triangles sharing that point agree.
      for (const v of rest) {
        for (const [level] of cuts) if (abs(v.band - level) < 0.004) v.band = level;
      }
      for (const [level, kind] of cuts) {
        const [zone, remaining] = cut(rest, level);
        surface(zone, kind);
        rest = remaining;
        if (rest.length === 0) break;
      }
    }
    surface(rest, 'rock');
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  const rock = new T.Mesh(g, stoneFinish);
  return { rock, samples };
}
