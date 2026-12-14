import { Bone, Vector3 } from 'three';
import { team, trim, slate } from './joinery.mjs';

const { sin, cos, PI } = Math;
const mast = 'Spine2',
  cloth = 'Sashimono';
const wood = 0x5e321e,
  bronze = 0xac7441,
  brass = 0xe1b766,
  ivory = 0xeeead1;
const origin = [0.16, 2.112, -0.303];

// The top corner is fixed to the pole. One extra sampled joint is
// shared by both faces and the sewn crest, with weight toward the fly.
export function bannerBone(source) {
  const spine = source.find((b) => b.name === mast);
  const panel = new Bone();
  panel.name = cloth;
  panel.position.copy(spine.worldToLocal(new Vector3(...origin)));
  spine.add(panel);
  panel.updateMatrixWorld(true);
  return [...source, panel];
}

export function bannerWave(panel, t, walking) {
  const phase = t * PI * 2;
  panel.rotation.set(
    0.013 * cos(phase),
    (0.147 * sin(phase) + 0.043 * sin(2 * phase - 0.3)) * (walking ? 1 : 0.5),
    0.044 * sin(phase + 0.658),
  );
  panel.updateMatrixWorld(true);
}

function silk(g, finish) {
  const [x, y, z] = origin.map((v) => v * 1000);
  const span = 319;
  const change = (v) => sin(PI * v);
  function pt(u, v, c, side) {
    const bulge = sin(u * 7.522 + v * 2.53) + 0.57 * sin(u * 12.564 - v * 1.164);
    return g.point(
      x + span * u - 32 * v,
      y - 543 * v - 25 * u * u - 8 * bulge * u,
      z - 264 * u + 84 * v + u * bulge * 24 + side * 3,
      c,
      [mast, cloth, u],
      0.97 - 0.074 * bulge * change(u),
    );
  }
  // Retain the woven border while keeping the field a single color.
  const cols = [0, 0.028, 0.086, 0.211, 0.362, 0.5, 0.654, 0.799, 0.915, 0.964, 1];
  const rows = [0, 0.021, 0.06, 0.19, 0.34, 0.49, 0.637, 0.79, 0.934, 0.979, 1];
  for (const side of [-1, 1]) {
    let prev;
    for (let j = 0; j < rows.length; j++) {
      const row = [];
      const v = rows[j];
      for (let i = 0; i < cols.length; i++) {
        const u = cols[i];
        const border = Math.min(i, j, cols.length - 1 - i, rows.length - 1 - j);
        const tone = border === 0 ? slate : border === 1 ? brass : v > 0.788 ? trim : team;
        row.push(pt(u, v, tone, side));
        if (i && j) {
          const a = side > 0 ? i : i - 1,
            b = side > 0 ? i - 1 : i;
          g.face(prev[a], prev[b], row[b]);
          g.face(prev[a], row[b], row[a]);
        }
      }
      prev = row;
    }
    finish('cloth');
    // Three embroidered lozenges. Sew each color separately so the
    // simplifier cannot merge the white center into the edging.
    for (const [r, tone, layer] of [
      [1.0, 0x472928, 2.93],
      [0.769, ivory, 4.21],
    ]) {
      for (const [u, v] of [
        [0.337, 0.385],
        [0.666, 0.385],
        [0.503, 0.582],
      ]) {
        const hub = pt(u, v, tone, side * layer);
        let previous;
        for (let j = 0; j <= 8; j++) {
          const t = (side * PI * j) / 4;
          const size = (j % 2 ? 0.729 : 1) * r;
          const edge = pt(u + 0.169 * cos(t) * size, v + 0.155 * sin(t) * size, tone, side * layer);
          if (j) g.face(hub, edge, previous);
          previous = edge;
        }
      }
      finish('cloth');
    }
  }
}

export function sashimono(g, finish) {
  const [x, y, z] = origin.map((v) => v * 1000);
  g.tube(
    mast,
    wood,
    [
      [97, 1026, -123, 19],
      [101, 1116, -154, 17],
      [114, 1328, -193, 14],
      [128, 1569, -219, 11],
      [x, y, z, 11],
      [x + 3, y + 33, z - 3, 8],
    ],
    8,
  );
  for (const [u, v, w, r] of [
    [101, 1156, -139, 27],
    [112, 1304, -146, 25],
    [x, y + 32, z - 2, 15],
  ]) {
    g.blob(mast, bronze, u, v, w, r, 22, r * 1.941, 8, 4);
  }
  finish('wood');
  silk(g, finish);
}
