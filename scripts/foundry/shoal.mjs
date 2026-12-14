import { Mesh, MeshStandardMaterial } from 'three';
import { recipe } from './studio.mjs';
import { Anatomy } from './anatomy.mjs';

const body = 'Fish';
const flanks = [
  0x334e47, 0x45624f, 0x69816b, 0xa9ae87, 0xd6c993, 0xb3b198, 0xd9e5d9, 0xd8e1db, 0xb3bfbd, 0x99b5ae, 0x98b1ad,
];

// Preserve the studio fish's body profile, but pull the tail into a
// narrower peduncle, round the snout and tuck in the belly near the head.
function profile() {
  const koi = recipe('koi-fish').getObjectByName('KoiBody');
  const rings = koi.children.find((m) => m.geometry?.type === 'LatheGeometry').geometry.parameters.points;
  const samples = rings.map(({ x, y }) => [0.05 + y * 0.32, x * 0.235]);
  return [
    [-0.202, 0, 0.004],
    [-0.184, 0.007, 0.004],
    [-0.174, 0.012, 0.004],
    [-0.156, 0.014, 0.004],
    ...samples.slice(1, -1).map(([z, r]) => [z, r, 0.005 - Math.max(z - 0.12, 0) * 0.04]),
    [0.29, 0.021, 0.001],
    [0.309, 0.009, -0.005],
    [0.312, 0, -0.005],
  ];
}

function skin(g, rings) {
  const sides = 20;
  g.strip(
    rings.length,
    sides,
    (j, t, i) => {
      const [z, w, y] = rings[j];
      const row = Math.min(i, sides - i);
      const pigment = flanks[row];
      const shade = 1 + 0.084 * Math.sin(j * 7.87 + row * 3.28) + ((j + row) % 3 === 0 ? 0.086 : -0.034);
      return g.point(w * Math.sin(t), y + w * Math.cos(t) * 1.235, z, pigment, body, shade);
    },
    true,
    'start end',
  );
}

// Rays fan out from the body to a scalloped edge. Join both sides at
// the edge so thin fins read from above and at a low grazing angle.
function fin(g, root, edge, axis = 0, depth = 0.0024) {
  const at = (p, offset, tint) => {
    const q = p.slice();
    q[axis] += offset;
    return g.point(...q, tint, body);
  };
  const base = at(root, 0, 0x666955);
  let prev;
  edge.forEach((p, i) => {
    const q = p.map((v, j) => 0.46 * root[j] + 0.54 * v);
    const tip = at(p, 0, i % 2 === 0 ? 0x585e4d : 0xadb998);
    const row = [-1, 1].map((s) => at(q, s * depth, i % 2 === 0 ? 0x918455 : 0xcdb675));
    if (prev)
      for (let side = 0; side < 2; side++) {
        const a = prev.row[side],
          b = row[side];
        const face = (a, b, c) => (side ? g.face(a, b, c) : g.face(a, c, b));
        face(base, a, b);
        face(a, prev.tip, tip);
        face(a, tip, b);
      }
    prev = { row, tip };
  });
}
function fins(g) {
  fin(
    g,
    [0, 0.004, -0.136],
    [
      [0, 0.013, -0.147],
      [0, 0.055, -0.211],
      [0, 0.078, -0.258],
      [0, 0.087, -0.31],
      [0, 0.068, -0.294],
      [0, 0.055, -0.274],
      [0, 0.037, -0.252],
      [0, 0.021, -0.241],
      [0, 0.003, -0.236],
      [0, -0.015, -0.24],
      [0, -0.03, -0.248],
      [0, -0.048, -0.266],
      [0, -0.061, -0.29],
      [0, -0.072, -0.301],
      [0, -0.071, -0.269],
      [0, -0.053, -0.218],
      [0, -0.008, -0.147],
    ],
    0,
    0.005,
  );
  fin(
    g,
    [0, 0.046, 0.04],
    [
      [0, 0.049, 0.119],
      [0, 0.079, 0.059],
      [0, 0.102, -0.022],
      [0, 0.095, -0.032],
      [0, 0.09, -0.052],
      [0, 0.079, -0.055],
      [0, 0.073, -0.076],
      [0, 0.055, -0.081],
      [0, 0.052, -0.096],
      [0, 0.037, -0.093],
      [0, 0.023, -0.105],
    ],
  );
  fin(
    g,
    [0, -0.025, -0.025],
    [
      [0, -0.046, 0.008],
      [0, -0.062, -0.041],
      [0, -0.067, -0.084],
      [0, -0.05, -0.077],
      [0, -0.048, -0.096],
      [0, -0.018, -0.084],
    ],
  );
  for (const s of [-1, 1]) {
    fin(
      g,
      [0.041 * s, -0.016, 0.163],
      [
        [0.049 * s, -0.004, 0.16],
        [0.076 * s, -0.005, 0.127],
        [0.093 * s, -0.005, 0.095],
        [0.106 * s, -0.01, 0.048],
        [0.091 * s, -0.017, 0.053],
        [0.084 * s, -0.023, 0.043],
        [0.074 * s, -0.027, 0.061],
        [0.065 * s, -0.032, 0.056],
        [0.04 * s, -0.038, 0.094],
      ],
      1,
    );
    fin(
      g,
      [0.018 * s, -0.038, 0.067],
      [
        [0.044 * s, -0.048, 0.047],
        [0.059 * s, -0.066, -0.007],
        [0.049 * s, -0.071, -0.023],
        [0.033 * s, -0.077, -0.034],
        [0.019 * s, -0.057, 0.014],
      ],
      1,
    );
  }
}
// Trace each cover over the changing section of the head. The free
// edge is lifted just enough to leave a narrow crease against the flank.
function cover(g, rings, s) {
  const tints = [0x4d5642, 0x99a789, 0xbbb796, 0xd4c89b, 0xbdc8aa];
  const ribs = [1, 0.95, 0.81, 0.42, 0];
  g.strip(
    ribs.length,
    14,
    (j, t) => {
      const u = Math.cos(t) * ribs[j];
      const a = Math.sin(t) * ribs[j] * 0.835 - 0.105;
      const z = 0.199 + 0.035 * u + 0.022 * a * a + 0.006 * a;
      const k = rings.findIndex(([p]) => p >= z);
      const [z0, r0, y0] = rings[k - 1],
        [z1, r1, y1] = rings[k];
      const f = (z - z0) / (z1 - z0);
      const r = r0 + (r1 - r0) * f;
      const lift = (j === 0 ? 0.0004 : 0.0014 + 0.0016 * (1 - u)) - 0.009 * Math.max(0, u + 0.04);
      return g.point(s * (Math.cos(a) * r + lift), y0 + (y1 - y0) * f + 1.235 * r * Math.sin(a), z, tints[j], body);
    },
    s > 0,
    'end',
  );
}

function head(g, rings) {
  for (const s of [-1, 1]) {
    cover(g, rings, s);
    g.eye(body, s, 0.038, 0.015, 0.246, 0.013, 0.35, 0xe6b65e, 0.43);
    g.tube(
      body,
      0x5c4532,
      [
        [s * 0.028, -0.012, 0.27, 0.0005],
        [s * 0.02, -0.011, 0.289, 0.0025],
        [s * 0.012, -0.01, 0.305, 0.002],
        [0, -0.01, 0.313, 0.002],
      ],
      5,
    );
  }
  g.blob(body, 0xbaa071, 0, -0.014, 0.298, 0.015, 0.005, 0.014, 8, 4);
}
export function shoalFish() {
  const g = new Anatomy([{ name: body }]);
  const rings = profile();
  const rows = [];
  for (let j = 0; j < rings.length; j++) {
    if (j >= 4 && j <= 7) {
      const p = rings[j - 1],
        q = rings[j];
      for (let i = 1; i < 4; i++) rows.push(p.map((v, k) => v + ((q[k] - v) * i) / 4));
    }
    rows.push(rings[j]);
  }
  skin(g, rows);
  fins(g);
  head(g, rings);
  const geometry = g.geometry();
  geometry.deleteAttribute('joints');
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true }));
}
