import { Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { Faces } from './faces.mjs';
import { beam, box, group, oak, round, timber, wood } from './joinery.mjs';

const { sin, cos, PI } = Math;
const gold = [0xe2a63e, 0xffda77];
const ore = [0x4f4c49, 0x706963, 0x858180, 0x706c67, 0x61594e, 0x5d5b53];

// Keep the gold seam on the fractured faces. The cut passes between
// two rings of adjacent corners, leaving bare rock at the crown.
export function fragment(g, x, y, z, size, seed, rich = true) {
  const f = new Faces();
  const point = (i, u) => {
    const a = seed + (i * PI) / 3;
    const r = [0.72, 0.96, 1, 0.68][u] * (1 + sin(i * 49.23 + seed * 61) * 0.17);
    const h = [-0.55, 0.031, 0.337, 0.61][u] + 0.19 * cos(seed + i * 5.153) + 0.035 * cos(u * 29 + i);
    return [x + size * (r * cos(a) + 0.061 * u), y + size * h, z + size * 0.91 * r * sin(a)];
  };
  const crown = [x + 0.24 * size, y + 0.763 * size, z - 0.142 * size];
  const rings = Array.from({ length: 6 }, (_, i) => [0, 1, 2, 3].map((u) => point(i, u)));
  for (let i = 0; i < 6; i++) {
    const a = rings[i],
      b = rings[(i + 1) % 6];
    const tag = seed + 3 * i;
    for (let u = 0; u < 3; u++) {
      const seam = rich && u === 1 && i !== seed % 6;
      f.quad(seam ? gold[(tag >>> 1) % 2] : ore[(tag + u) % 6], a[u], a[u + 1], b[u + 1], b[u]);
    }
    f.triangle(rich && i === seed % 6 ? gold[0] : ore[(seed + i) % 6], a[3], crown, b[3]);
    f.triangle(ore[0], a[0], b[0], [x, y - size * 0.5, z]);
  }
  f.addTo(g);
}

const iron = 0x443f39,
  rope = 0xd0ac72;
const drumY = 1.451,
  axis = 0.31,
  radius = 0.151;
const pitZ = axis + radius;

function ring(parent, color, x, y, z, r, girth, n = 18) {
  const mesh = new Mesh(new TorusGeometry(r, girth, 5, n), new MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = PI / 2;
  parent.add(mesh);
}
function spindle(g, c, x, r, len, n = 12) {
  round(g, c, x, drumY, axis, r, len, r, n).rotation.z = PI / 2;
}

// Model only the rounded outer faces of each turn. The far half
// of its cross section is buried in the neighbouring turns and axle.
function winding(g) {
  const wraps = new Faces();
  const point = (x, r, i) => [x, drumY + r * sin((i * PI) / 8), axis + r * cos((i * PI) / 8)];
  for (let turn = -5; turn <= 5; turn++) {
    const x = turn * 0.029;
    for (let i = 0; i < 16; i++) {
      const ridge = (j) => point(x, radius + 0.016, j);
      const lip = (s, j) => point(x + 0.0146 * s, radius - 0.004, j);
      wraps.quad(turn % 3 ? rope : 0x9b753f, lip(-1, i), ridge(i), ridge(i + 1), lip(-1, i + 1));
      wraps.quad(rope, ridge(i), lip(1, i), lip(1, i + 1), ridge(i + 1));
    }
  }
  wraps.addTo(g);
}

function headgear(g) {
  // Frames straddle the shaft. Each cheek of the drum sits just
  // inboard of a bearing, leaving clearance for the hand wheel.
  for (const side of [-1, 1]) {
    const x = side * 0.26;
    for (const foot of [-0.297, 0.771]) {
      const top = [x, drumY + 0.099, axis];
      timber(g, wood, [x, 0.073, foot], top, 0.072, 0.075);
      box(g, iron, x, 0.132, foot, 0.09, 0.116, 0.098);
    }
    box(g, oak, x, 0.71, 0.268, 0.063, 0.074, 0.611);
    box(g, wood, x, drumY, axis, 0.091, 0.134, 0.237);
    box(g, iron, x, drumY + 0.078, axis, 0.107, 0.032, 0.207);
    spindle(g, iron, side * 0.305, 0.078, 0.025);
    spindle(g, wood, side * 0.186, 0.19, 0.041, 20);
    ring(g, iron, side * 0.186, drumY, axis, 0.186, 0.013);
  }
  box(g, beam, 0, drumY + 0.256, axis, 0.677, 0.071, 0.084);
  for (const side of [-1, 1]) {
    box(g, wood, side * 0.26, drumY + 0.162, axis, 0.064, 0.156, 0.065);
    box(g, iron, side * 0.26, drumY + 0.254, axis, 0.045, 0.087, 0.096);
  }
  box(g, wood, 0, 0.467, -0.141, 0.563, 0.08, 0.065);
  box(g, wood, 0, 0.174, -0.244, 0.58, 0.064, 0.064);
  timber(g, beam, [-0.26, 0.231, -0.224], [0.26, 0.468, -0.134], 0.04, 0.044);
  spindle(g, beam, 0, 0.049, 0.742);
  spindle(g, oak, 0, radius - 0.002, 0.35, 20);
  winding(g);
  // The last visible wrap feeds the line vertically, tangent to the drum.
  round(g, rope, 0, (drumY + 1) / 2, pitZ, 0.014, drumY - 1, 0.014, 8);
  ring(g, oak, 0.347, drumY, axis, 0.258, 0.022, 22);
  ring(g, iron, 0.347, drumY, axis, 0.276, 0.009, 22);
  const wheel = group(g, 0.347, drumY, axis);
  for (let i = 0; i < 4; i++) box(wheel, wood, 0, 0, 0, 0.026, 0.532, 0.028).rotation.x = (PI * i) / 4;
  spindle(g, iron, 0.347, 0.061, 0.064);
  round(wheel, wood, 0.061, -0.178, 0.178, 0.022, 0.147, 0.019).rotation.z = PI / 2;
}
function kibble(g) {
  const bucket = group(g, 0, 0.442, pitZ);
  const r = 0.151;
  for (let i = 0; i < 14; i++) {
    const wall = group(bucket, 0, 0, 0, (2 * PI * i) / 14);
    box(wall, i % 3 ? wood : oak, 0, 0.154, r, 0.068, 0.304, 0.021);
  }
  round(bucket, beam, 0, 0.023, 0, r, 0.028, r, 14);
  round(bucket, 0x4f4c49, 0, 0.257, 0, r, 0.047, r, 14);
  for (const y of [0.057, 0.254]) {
    const hoop = group(bucket, 0, y, 0);
    hoop.rotation.z = PI / 2;
    ring(hoop, iron, 0, 0, 0, r + 0.013, 0.012, 14);
  }
  for (const side of [-1, 1]) {
    round(bucket, 0x817566, 0.17 * side, 0.263, 0, 0.022, 0.043).rotation.z = PI / 2;
    timber(bucket, iron, [0.173 * side, 0.263, 0], [0.023 * side, 0.546, 0], 0.016);
  }
  const loop = group(bucket, 0, 0.552, 0);
  loop.rotation.y = PI / 2;
  ring(loop, iron, 0, 0, 0, 0.028, 0.011, 10);
  for (let i = 0; i < 7; i++) {
    fragment(
      bucket,
      0.093 * sin((i * PI) / 3),
      i ? 0.297 : 0.355,
      i ? 0.093 * cos((i * PI) / 3) : 0,
      0.063 + 0.006 * cos(i * 4),
      25 + i,
      i % 3 !== 1,
    );
  }
}
function pit(g) {
  const ground = group(g, 0, 0.073, pitZ);
  box(ground, 0x251f1c, 0, 0.004, 0, 0.485, 0.008, 0.566);
  for (let i = 0; i < 3; i++) {
    const y = 0.031 + i * 0.061;
    for (const s of [-1, 1]) {
      box(ground, i % 2 ? beam : wood, s * 0.203, y, 0, 0.052, 0.06, 0.635);
      box(ground, i % 2 ? wood : beam, 0, y, s * 0.258, 0.536, 0.06, 0.06);
    }
  }
  for (const s of [-1, 1]) {
    box(ground, oak, 0, 0.196, s * 0.258, 0.548, 0.026, 0.092);
    box(ground, iron, s * 0.161, 0.207, 0.258, 0.031, 0.019, 0.102);
  }
}
export function windlass(root) {
  const g = group(root, 0.539, 0, 0);
  pit(g);
  headgear(g);
  kibble(g);
}
