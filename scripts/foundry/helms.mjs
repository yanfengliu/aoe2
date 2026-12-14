import { Vector3 } from 'three';
import { Anatomy } from './anatomy.mjs';
import { plume } from './crest.mjs';

const { sin, cos } = Math;
const helm = 'Head';
const brass = 0xbc9253,
  gilt = 0xd4b276,
  copper = 0x906138;
const iron = 0x495967,
  steel = 0x84929c,
  bright = 0xb6bfc1,
  shadow = 0x24303c;

export function closedHelm(id) {
  return id === 'knight' || id === 'veteran' || id === 'templar';
}

// Coordinates here are millimetres from the head pivot. At each section
// the front and rear depths are independent, with a ridge over the nose.
function surface(t, w, front, back, ridge = 0) {
  const c = cos(t);
  return [w * sin(t), c * (c < 0 ? back : front) + ridge * Math.max(0, c) ** 14];
}
function shell(g, rows, n = 24, cap = false) {
  g.strip(
    rows.length,
    n,
    (i, t) => {
      const [y, w, front, back, metal, ridge, bias = 0] = rows[i];
      const [x, z] = surface(t, w, front, back, ridge);
      return g.point(x, y + bias * cos(t), z, metal, helm, 0.94 + 0.064 * cos(t * 2.1) + 0.015 * sin(t * 4 + i));
    },
    false,
    cap ? 'end' : '',
  );
}
// Work in a single quadrilateral of the cheek panel. Each slot has
// a rolled rim, short return and a recessed back below the surface.
function recess(g, corners) {
  function mix(u, v) {
    const w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const at = (key) => corners.reduce((sum, p, i) => sum + w[i] * p[key], 0);
    return [at('x'), at('y'), at('z')];
  }
  let loop = corners.map((p) => p.index);
  for (const [width, height, depth, tint] of [
    [0.54, 0.68, 0, bright],
    [0.4, 0.59, 1.3, iron],
    [0.4, 0.59, 7, 0x1f2226],
  ]) {
    const next = [];
    for (const [du, dv] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const [x, y, z] = mix(0.5 + du * width * 0.5, 0.5 + dv * height * 0.5);
      const scale = 1 - depth / Math.hypot(x, z);
      next.push(g.point(x * scale, y, z * scale, tint, helm));
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      g.face(loop[i], loop[j], next[j]);
      g.face(loop[i], next[j], next[i]);
    }
    loop = next;
  }
  g.face(loop[0], loop[1], loop[2]);
  g.face(loop[0], loop[2], loop[3]);
}

function panel(g, rows, count = 20, vent = -1) {
  let last;
  for (let i = 0; i < rows.length; i++) {
    const [y, w, d, ridge, angle, color, bias = 0] = rows[i];
    const ring = [];
    for (let k = 0; k <= count; k++) {
      const t = angle * ((k * 2) / count - 1);
      const [x, z] = surface(t, w, d, d, ridge);
      const height = y + bias * cos(t);
      const index = g.point(x, height, z, color, helm, 0.975 + 0.06 * cos(2 * t));
      ring.push({ x, y: height, z, index });
      if (!i || !k) continue;
      const slot = (Math.abs(k - 0.5 - count / 2) * 2) / count;
      const quad = [last[k - 1], last[k], ring[k], ring[k - 1]];
      if (i === vent && slot * angle > 0.39 && slot * angle < 0.95) recess(g, quad);
      else {
        g.face(quad[0].index, quad[1].index, index);
        g.face(quad[0].index, index, quad[3].index);
      }
    }
    last = ring;
  }
}
function shellTop(g, pointed) {
  const top = pointed ? 243 : 218;
  shell(
    g,
    [
      [7, 84, 71, 103, iron, 6, -18],
      [18, 100, 98, 124, steel, 7, -19],
      [61, 109, 101, 133, steel, 8, -4],
      [117, 109, 101, 131, iron, 10],
      [143, 106, 106, 130, steel, 9],
      [160, 100, 102, 124, bright, 8],
      [176, 88, 91, 110, steel, 9],
      [top - 25, 69, 70, 91, steel, 6],
      [top - 9, 38, 37, 57, bright, 3],
      [top, 0, 0, 0, steel],
    ],
    24,
    true,
  );
  g.tube(
    helm,
    steel,
    [
      [0, 152, 114, 4],
      [0, 184, 97, 6],
      [0, top - 7, 57, 6],
      [0, top + 1, -7, 6],
      [0, top - 17, -76, 5],
      [0, 159, -126, 3],
    ],
    6,
  );
}
function cheek(g, pointed) {
  const ridge = pointed ? 64 : 33;
  panel(
    g,
    [
      [8, 85, 101, 12, 1.53, shadow, -15],
      [9, 92, 117, 17, 1.54, steel, -16],
      [16, 101, 119, 22, 1.56, bright, -15],
      [32, 111, 121, 25, 1.57, iron, -11],
      [74, 116, 122, ridge * 0.96, 1.59, steel, -8],
      [81, 116, 121, ridge, 1.6, bright, -6],
      [94, 115, 119, ridge * 0.8, 1.59, steel, -7],
      [97, 113, 117, ridge * 0.77, 1.59, bright, -6],
      [97, 104, 106, 7, 1.58, iron, -6],
    ],
    24,
    4,
  );
  panel(
    g,
    [
      [115, 104, 105, 7, 1.63, iron, -4],
      [115, 118, 126, 14, 1.63, shadow, -4],
      [121, 119, 130, 15, 1.63, bright, -5],
      [129, 117, 124, 14, 1.65, steel, -4],
      [144, 111, 114, 9, 1.64, iron, -1],
      [154, 105, 104, 6, 1.57, steel],
    ],
    22,
  );
  for (const s of [-1, 1]) g.blob(helm, iron, s * 111, 106, -11, 13, 29, 31, 10, 6);
}
function greatHelm(g) {
  shell(
    g,
    [
      [-22, 99, 114, 134, iron, 2, -8],
      [-20, 115, 124, 148, steel, 8, -9],
      [-10, 116, 124, 148, bright, 10, -10],
      [0, 114, 120, 146, iron, 11, -8],
      [62, 115, 121, 143, steel, 11, -5],
      [88, 115, 120, 140, steel, 10],
      [89, 101, 98, 124, shadow, 4],
      [116, 99, 100, 125, shadow, 4],
      [118, 114, 121, 139, iron, 10],
      [144, 112, 117, 136, steel, 9],
      [193, 104, 110, 128, steel, 6],
      [213, 102, 106, 123, bright, 5],
      [219, 100, 102, 120, steel, 6],
      [231, 79, 83, 97, steel, 4],
      [246, 0, 0, 0, bright],
    ],
    24,
    true,
  );
  panel(
    g,
    [
      [15, 116, 132, 14, 1, iron, -6],
      [70, 119, 131, 14, 1, steel, -4],
      [91, 118, 129, 13, 1, bright, -3],
      [93, 102, 97, 8, 1, iron, -3],
    ],
    16,
    1,
  );
}

// Inset dark lining behind the brow.
function lining(g, flat) {
  const ink = 0x141317;
  if (flat) {
    panel(
      g,
      [
        [88, 111, 117, 10, 1.61, ink],
        [119, 111, 118, 10, 1.61, ink],
      ],
      24,
    );
  } else {
    panel(
      g,
      [
        [89, 112, 110, 11, 1.56, ink],
        [123, 112, 110, 11, 1.56, ink],
      ],
      24,
    );
  }
}

function collar(g, pointed) {
  const offset = pointed ? 30 : 7;
  const rows = [
    [-98, 97, 102, 94, iron, 1, -8],
    [-81, 101, 102, 99, iron, 3, -8],
    [-74, 107, 108, 104, steel, 1, -8],
    [-64, 104, 105, 103, iron, 2, -8],
    [-55, 99, 104, 104, shadow, 1, -8],
    [-53, 111, 117, 118, bright, 3, -6],
    [-47, 111, 115, 116, steel, 4, -7],
    [-36, 99, 104, 107, iron, 2, -7],
    [-30, 96, 98, 106, shadow, 0, -7],
  ];
  shell(
    g,
    rows.map(([y, ...row]) => [y + offset, ...row]),
    22,
  );
}

function edging(g, flat, pointed) {
  if (flat) {
    panel(g, [
      [118, 115, 123, 12, 1.64, brass],
      [124, 116, 124, 11, 1.64, gilt],
      [129, 115, 122, 10, 1.64, copper],
    ]);
    panel(
      g,
      [
        [-10, 115, 126, 12, 0.072, copper, -8],
        [19, 118, 136, 14, 0.076, brass, -7],
        [90, 118, 137, 13, 0.09, gilt, -2],
        [110, 118, 130, 13, 0.09, brass],
        [130, 115, 126, 11, 0.095, gilt],
        [145, 114, 117, 11, 0.068, copper],
        [215, 105, 108, 6, 0.064, gilt],
      ],
      4,
    );
    shell(g, [
      [194, 105, 112, 130, copper, 6],
      [198, 105, 112, 130, gilt, 6],
      [206, 104, 110, 128, brass, 5],
      [208, 103, 108, 127, copper, 4],
    ]);
  } else {
    panel(
      g,
      [
        [116, 119, 130, 14, 1.52, copper, -4],
        [120, 121, 132, 15, 1.52, gilt, -4],
        [124, 119, 129, 15, 1.52, brass, -4],
      ],
      24,
    );
    for (const s of [-1, 1]) {
      g.blob(helm, brass, s * 122, 106, -11, 6, 17, 17, 10, 5);
      g.blob(helm, gilt, s * 127, 106, -11, 3, 8, 8, 8, 4);
    }
  }
  for (const s of [-1, 1])
    for (const t of [0.24, 0.54, 0.88, 1.22]) {
      const [x, z] = surface(t, flat ? 113 : 116, flat ? 118 : 124, 130, flat ? 11 : 15);
      g.blob(helm, brass, x * s, flat ? 141 : 128, z - 1, 4.2, 4.2, 4.2, 6, 3);
    }
  if (pointed)
    g.tube(
      helm,
      brass,
      [
        [0, 231, -28, 18],
        [0, 242, -30, 23],
        [0, 251, -30, 17],
        [0, 265, -31, 23],
        [0, 269, -31, 21],
      ],
      10,
    );
}

export function helmet(id, bones) {
  const g = new Anatomy(bones);
  const flat = id === 'templar',
    pointed = id === 'veteran';
  if (flat) greatHelm(g);
  else {
    shellTop(g, pointed);
    cheek(g, pointed);
    collar(g, pointed);
  }
  const steelEnd = g.indexCount;
  edging(g, flat, pointed);
  const goldEnd = g.indexCount;
  lining(g, flat);
  // Tuck the collar into the original gorget and behind the jaw.
  shell(g, [
    [-112, 89, 89, 93, shadow],
    [-58, 84, 92, 92, iron],
    [-31, 88, 94, 100, shadow, 3, -8],
    [-19, 92, 97, 102, iron, 3, -8],
    [-12, 90, 94, 99, shadow, 3, -8],
    [24, 91, 97, 107, shadow, 3, -10],
  ]);
  const liningEnd = g.indexCount;
  if (pointed) plume(g);
  const p = bones.find((b) => b.name === helm).getWorldPosition(new Vector3());
  const scale = (flat ? 0.967 : pointed ? 0.898 : 1.08) * 0.001;
  const mesh = g.geometry().scale(scale, scale, scale).translate(p.x, p.y, p.z);
  return {
    mesh,
    ranges: [
      ['metal', 0, steelEnd],
      ['gold', steelEnd, goldEnd],
      ['leather', goldEnd, liningEnd],
      ['fur', liningEnd, g.indexCount],
    ],
  };
}
