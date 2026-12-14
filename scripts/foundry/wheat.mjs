import { Faces } from './faces.mjs';
import { group, timber, wood, team, trim } from './joinery.mjs';
import { closeModels } from './pieces.mjs';
import { scarecrow } from './scarecrow.mjs';

const earth = [0x705038, 0x866044, 0x785339, 0x916845, 0x83593d];
const ears = [0xe7ba5f, 0xf0c97b, 0xd7a650, 0xcea247, 0xe3ad4b, 0xe6c36b];
const leaves = [0xc19532, 0xadb048, 0xb79c3e, 0xb8a751, 0xb89443];
const { sin, cos } = Math;
const space = 0.39;
const width = 1.4865,
  depth = 1.466;

function stream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A continuous bed with alternating crests and furrows, tapering back
// to the level of the paths at the edges of the farm.
function furrows(g, close) {
  const random = stream(2041);
  const soil = new Faces();
  const steps = close ? 24 : 14;
  let previous;
  for (let k = 0; k <= steps; k++) {
    const row = [];
    for (let j = -8; j <= 8; j++) {
      const side = Math.abs(j) === 8,
        end = k === 0 || k === steps;
      const x = side ? Math.sign(j) * width : j * space * 0.5 + (random() - 0.5) * 0.043;
      const z = end ? (k ? depth : -depth) : (k / steps - 0.5) * 2.74 + (random() - 0.5) * 0.053;
      const y = side || end ? 0 : (j % 2 ? 0.047 : 0.091) + random() * 0.029;
      row.push([x, y, z]);
      if (previous && j > -8) {
        const i = row.length - 1;
        const c =
          earth[
            side || end || j === -7 || k === 1 ? 2 + (random() > 0.6 ? 2 : 0) : Math.floor(random() * earth.length)
          ];
        soil.quad(c, previous[i - 1], row[i - 1], row[i], previous[i]);
      }
    }
    previous = row;
  }
  soil.addTo(g);
}

function blade(faces, c, base, angle, len, h, width, close) {
  const dx = cos(angle),
    dz = sin(angle);
  const [x, y, z] = base;
  const p = (r, lift, edge) => [
    x + dx * len * r - dz * edge * width,
    y + h * lift,
    z + dz * len * r + dx * edge * width,
  ];
  const l = p(0.47, 0.89, -1),
    r = p(0.47, 0.8, 1),
    tip = p(1, 1, 0);
  if (!close) {
    faces.triangle(c, p(0, 0, -1), p(0, 0, 1), tip);
    faces.triangle(c, p(0, 0, 1), p(0, 0, -1), tip);
    return;
  }
  // The leaf bends at its widest point. Both surfaces can face the
  // camera, even along a row leaning away from the light.
  faces.triangle(c, base, l, r);
  faces.triangle(c, base, r, l);
  faces.triangle(c, l, tip, r);
  faces.triangle(c, l, r, tip);
}

function stalk(faces, stubble, row, k, close) {
  const random = stream((row + 9) * 36135371 + k * 1342679);
  const x = row * space + (random() - 0.5) * 0.236,
    z = (k - 18.5 + (random() - 0.5) * 0.8) * 0.068;
  const angle = random() * 6.28;
  const gx = 0.037 + (random() - 0.5) * 0.119;
  const gz = (random() - 0.5) * 0.156;
  const tall = 0.426 + random() * 0.189 + 0.044 * sin(6.2 * x + 4.6 * z);
  const tint = leaves[Math.floor(random() * leaves.length)];
  const head = tall < 0.47 && random() < 0.41 ? 0xb7ad48 : ears[Math.floor(random() * ears.length)];
  const grain = 0.122 + random() * 0.056;
  const s = close ? 1 : 1.48;
  const stem = (u) => [x + u * gx, 0.035 + u * tall, z + u * gz];
  const ear = (u) => [x + (1 + u * 0.63) * gx, 0.035 + tall + grain * u, z + (1 + u * 0.66) * gz];
  const ring = ([cx, cy, cz], radius) =>
    Array.from({ length: 3 }, (_, i) => {
      const a = angle + i * 2.0943951;
      return [cx + sin(a) * radius * s, cy, cz + cos(a) * radius * s];
    });
  const join = (a, b, color) => {
    for (let i = 0; i < 3; i++) faces.quad(color, a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i]);
  };
  const root = stem(0),
    neck = stem(1);
  const cut = ring(stem((0.104 + 0.051 * random()) / tall), 0.014);
  for (let i = 0; i < 3; i++) stubble.triangle(0xd9b853, root, cut[(i + 1) % 3], cut[i]);
  if (close) join(cut, ring(neck, 0.0065), 0xd9b853);
  else {
    for (const a of [angle, angle + 1.57]) {
      const dx = sin(a) * 0.022,
        dz = cos(a) * 0.022;
      faces.triangle(tint, [x - dx, 0.035, z - dz], [x + dx, 0.035, z + dz], neck);
    }
  }
  blade(faces, tint, stem(0.36), angle, 0.183, 0.221, 0.028 * s, close);
  blade(faces, tint, stem(0.64), angle + 3.36, 0.132, 0.213, 0.021 * s, close);
  blade(faces, 0x989843, stem(0.248), angle + 1.74, 0.161, 0.291, 0.031 * s, close);
  const a = ring(ear(close ? 0.28 : 0.48), 0.028),
    b = close ? ring(ear(0.73), 0.025) : a;
  if (close) join(a, b, head);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    faces.triangle(head, neck, a[j], a[i]);
    faces.triangle(head, b[i], b[j], ear(1));
    if (close || !i) {
      const [px, py, pz] = ear(1.22);
      const theta = angle + i * 2.0943951;
      faces.triangle(0xf6d88d, b[i], ear(0.88), [px + sin(theta) * 0.032, py, pz + cos(theta) * 0.032]);
    }
  }
}

function indices(root) {
  let count = 0;
  root.traverse(({ geometry: g }) => {
    if (g) count += (g.index ?? g.attributes.position).count;
  });
  return count;
}

// Keep a low owner-colored tie visible on every stake, even when a
// group of adjacent plots shares one scarecrow.
function marker(g) {
  const s = group(g, 1.225, 0, 0.958, -0.19);
  timber(s, wood, [0, 0.048, 0], [0.037, 0.806, -0.035], 0.047);
  const folds = new Faces();
  const edge = [
    [0.054, 0.774, -0.033],
    [0.124, 0.763, 0.006],
    [0.18, 0.736, -0.012],
    [0.246, 0.711, 0.034],
  ];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i];
    const lower = ([x, y, z]) => [x - 0.04, y - 0.091, z + 0.012];
    folds.quad(team, a, lower(a), lower(b), b);
    folds.quad(team, b, lower(b), lower(a), a);
  }
  folds.addTo(s);
  timber(s, trim, [0.034, 0.666, -0.031], [0.034, 0.778, -0.032], 0.063);
}

function plot(close) {
  const g = group();
  // The studio emits opaque faces in traversal order. Clip the front
  // to hide the scarecrow, the tail to expose cut stalks. The seedbed,
  // stubble and boundary stake remain part of the same selectable plot.
  scarecrow(g);
  const start = indices(g);
  furrows(g, close);
  marker(g);
  const stubble = new Faces(),
    rows = [];
  for (let r = -3; r <= 3; r++) {
    const plants = new Faces();
    for (let k = 0; k < 38; k += close ? 1 : 2) stalk(plants, stubble, r, k, close);
    rows.push(plants);
  }
  stubble.addTo(g);
  const ends = [indices(g)];
  for (const row of rows) {
    row.addTo(g);
    ends.push(indices(g));
  }
  g.userData.furrows = { start, ends };
  return g;
}

export function field() {
  const far = plot(false);
  closeModels.set(far, { model: plot(true) });
  return far;
}
