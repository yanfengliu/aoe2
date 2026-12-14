import { Vector3 } from 'three';
import { Anatomy } from './anatomy.mjs';

// Height and width follow the hem of the original clothes.
// The ankle and flex line below come from the actual animation rig.
const styles = {
  villager: [0.147, 0.056, 0x845431],
  farmer: [0.352, 0.085, 0x7a452a],
  guard: [0.423, 0.089, 0x593925],
  knight: [0.141, 0.055, 0x767579, 'plate'],
  champion: [0.151, 0.059, 0x9e9e9c, 'plate'],
  monk: [0.142, 0.044, 0x69462e, 'sandals'],
  archer: [0.315, 0.074, 0x745b41],
  pike: [0.184, 0.073, 0x56382a],
  janissary: [0.36, 0.077, 0x654334],
  warrior: [0.155, 0.043, 0x744827, 'sandals'],
  matron: [0.135, 0.058, 0x50332b],
  huskarl: [0.409, 0.078, 0x513526],
  berserker: [0.354, 0.082, 0x705238],
  woad: [0.276, 0.066, 0x84502d],
  swordsman: [0.39, 0.078, 0x653e29],
  arbalest: [0.298, 0.073, 0x66422f],
  chuKoNu: [0.253, 0.063, 0x403333],
  conquistador: [0.403, 0.079, 0x4d3022],
  marksman: [0.144, 0.066, 0x775942],
  samurai: [0.134, 0.048, 0x444954, 'plate'],
  lancer: [0.314, 0.077, 0x634a2c],
  horseman: [0.385, 0.078, 0x593325],
  camelRider: [0.326, 0.076, 0x52322a],
  rider: [0.392, 0.081, 0x633b28],
  veteran: [0.193, 0.064, 0x8e8c87, 'plate'],
  templar: [0.186, 0.085, 0xb1afa7, 'plate'],
  friar: [0.131, 0.038, 0x725234, 'sandals'],
};

const contour = [
  // distance from ankle, half width, upper height, sole lift (millimetres)
  [-77, 0, 50, 4],
  [-71, 28, 86, 1],
  [-55, 42, 109, 0],
  [-24, 46, 119, 0],
  [5, 45, 121, 0],
  [38, 44, 111, 3],
  [65, 49, 94, 3],
  [89, 54, 78, 1],
  [113, 57, 67, 0],
  [142, 56, 60, 0],
  [165, 49, 54, 1],
  [184, 36, 46, 4],
  [196, 21, 38, 7],
  [201, 0, 30, 10],
];

const ease = (x) => Math.max(0, Math.min(1, x));
const round = (n) => Math.sign(n) * Math.abs(n) ** 0.676;
const lining = 0x3d281f;

// Bind the front of the sole, uppers and straps to the same crease.
// The wider part of the forefoot follows the metatarsals into the toes.
function last(bones, side, kind, id) {
  const foot = side + 'Foot',
    toe = side + 'ToeBase',
    leg = side + 'Leg';
  const joint = (key) => bones.find((b) => b.name === key).getWorldPosition(new Vector3());
  const a = joint(foot),
    b = joint(toe),
    knee = joint(leg);
  const thick = kind === 'plate' ? 1.108 : id === 'matron' ? 0.91 : 1;
  const reach = Math.max(0.95, Math.min(1.09, (b.z - a.z) * 3.4 + 0.546));
  const sign = side === 'Left' ? 1 : -1;
  function sole(z) {
    const t = ease((z * 0.001 * reach - (b.z - a.z) * 0.64) / 0.08);
    return [foot, toe, t];
  }
  function center(z) {
    const p = ease(z * 0.006);
    return a.x + (b.x - a.x) * p - sign * ease((z - 85) / 104) * 0.009;
  }
  return { id, foot, leg, a, knee, sign, thick, reach, sole, center, extra: kind === 'sandals' ? 17 : 3 };
}
function shell(g, f, rows, material, steps) {
  g.strip(
    rows.length,
    steps,
    (i, t) => {
      const [z, w, low, high, tint] = rows[i];
      const side = round(Math.cos(t)),
        u = 0.5 + 0.5 * round(Math.sin(t));
      const y = 0.001 * (low + (high - low) * u);
      const x = f.center(z) + side * w * f.thick * 0.001;
      const light = 0.73 + 0.29 * u + Math.cos(3 * t) * 0.036;
      return g.point(x, y, f.a.z + z * f.reach * 0.001, tint ?? material, f.sole(z), light);
    },
    false,
    'start end',
  );
}
function outsole(g, f) {
  const rows = contour.map(([z, w, , lift]) => [
    z + ease((z - 120) / 74) * f.extra,
    w * 1.075,
    lift,
    lift + 18,
    lining,
  ]);
  shell(g, f, rows, lining, 8);
}

// Progress up the ankle with the leg, preserving a little play at
// the heel. Cuffs follow the shin so they never slip down on a stride.
function shaft(g, f, top, width, color, kind) {
  const skin = kind === 'sandals';
  const metal = kind === 'plate';
  const edge = metal ? 0x736043 : skin ? color : 0x553223;
  const n = skin ? 0.035 : Math.min(width, Math.max(0.051 * f.thick, width * 0.739));
  const high = Math.max(0.133, top);
  const rows = [
    [0.041, 0.026, 0, color],
    [0.059, n * 1.04, 0, color],
    [0.081, n, 0.27, color],
    [0.101, n * 1.013, 0.62, color],
  ];
  if (high > 0.2)
    rows.push(
      [0.122, n * 1.06, 0.84, color],
      [0.128, n * 1.083, 0.93, edge],
      [0.135, n * 1.054, 1, color],
      [high * 0.66, width * 0.857, 1, color],
    );
  rows.push(
    [high - 0.023, width * 0.956, 1, color],
    [high - 0.019, width * 1.039, 1, edge],
    [high - 0.008, width * 1.042, 1, metal ? 0xab986c : edge],
    [high - 0.004, width, 1, color],
    [high, width * 0.79, 1, lining],
    [high - 0.018, width * 0.64, 1, lining],
  );
  // The cuff folds inward into a covered liner.
  g.strip(rows.length, 10, (i, t) => {
    const [y, r, v, tint] = rows[i];
    const climb = ease((y - f.a.y) / (f.knee.y - f.a.y));
    const x = f.a.x + (f.knee.x - f.a.x) * climb;
    const z = f.a.z + (f.knee.z - f.a.z) * climb - 0.008 * (1 - climb);
    return g.point(
      x + r * Math.cos(t),
      y,
      z - 1.094 * r * Math.sin(t),
      tint,
      [f.foot, f.leg, v],
      0.966 + 0.079 * Math.cos(t),
    );
  });
}

// Arch a narrow piece around the actual section of the upper. Short
// raised bands separate the toe plates. The diagonal ones are straps.
function strap(g, f, rows, at, span, rise, diagonal, tint) {
  const row = (z) => {
    const i = rows.findIndex((q) => q[0] > z);
    const a = rows[i - 1],
      b = rows[i],
      t = (z - a[0]) / (b[0] - a[0]);
    return a.slice(1, 4).map((v, k) => v + (b[k + 1] - v) * t);
  };
  let prev;
  const half = rows.length === 12 ? 5 : 6;
  for (let i = 0; i <= half + 2; i++) {
    const t = ((i - 1) / half) * Math.PI;
    const offset = i === 0 || i === half + 2 ? -3 : rise;
    const s = round(Math.cos(t));
    const u = 0.5 + round(Math.sin(t)) * 0.5;
    const pair = [-1, 1].map((side) => {
      const z = at + diagonal * s + span * side;
      const [w, low, high] = row(z);
      return g.point(
        f.center(z) + s * (w * f.thick + offset) * 0.001,
        (low + (high - low) * u + offset) * 0.001,
        f.a.z + z * f.reach * 0.001,
        tint,
        f.sole(z),
        0.7 + 0.34 * u,
      );
    });
    if (prev) {
      g.face(prev[0], pair[0], pair[1]);
      g.face(prev[0], pair[1], prev[1]);
    }
    prev = pair;
  }
}
function fastener(g, f, at) {
  const metal = 0xac854e;
  const p = (x, z) => {
    const depth = at + z + f.sign * x * 0.12;
    const high = depth < 89 ? 94 - (depth - 65) * 0.67 : 78 - (depth - 89) * 0.46;
    return [
      f.center(depth) + x * 0.001,
      (high + 5.6 - Math.abs(x) * 0.123) * 0.001,
      f.a.z + depth * 0.001 * f.reach,
      0.0025,
    ];
  };
  const loop = [
    [-13, 0],
    [-13, -9],
    [-10, -12],
    [10, -12],
    [13, -9],
    [13, 9],
    [10, 12],
    [-10, 12],
    [-13, 9],
    [-13, -2],
  ];
  g.tube(
    f.sole(at),
    metal,
    loop.map(([x, z]) => p(x, z)),
    5,
  );
  g.tube(f.sole(at), metal, [p(-13, 0), p(0, 0), p(12, 0)], 5);
}
function fitted(g, f, kind, color, height, width, mark) {
  const plated = kind === 'plate';
  const rows = contour.map(([z, w, h, lift]) => [z, w, 8 + lift, h, plated && z > 170 ? 0x86878a : color]);
  shell(g, f, rows, color, 12);
  shaft(g, f, height, width, color, kind);
  if (plated) {
    for (const at of [70, 96, 122, 148]) {
      strap(g, f, rows, at, 10, 2.7, 0, color);
      strap(g, f, rows, at + 10, 1.75, 3, 0, 0x505155);
    }
  } else if (['farmer', 'guard', 'swordsman', 'huskarl', 'berserker', 'matron', 'rider'].includes(f.id)) {
    const buckle = f.id === 'matron' ? 91 : 87;
    strap(g, f, rows, buckle, 13, 3.1, f.sign * 6, 0x4a3023);
    if (f.id !== 'matron') strap(g, f, rows, buckle + 31, 7, 2.7, f.sign * 7, 0x593927);
    mark('leather');
    fastener(g, f, buckle);
    mark('metal');
    return;
  } else {
    strap(g, f, rows, 53, 9, 2, 4, 0x4c3123);
    for (const k of [-1, 1]) {
      strap(g, f, rows, 79, 2.1, 2.15, k * 11, 0xb28a5b);
      strap(g, f, rows, 99, 2.1, 2.15, k * 11, 0x966f4a);
    }
  }
  mark(plated ? 'metal' : 'leather');
}
function sandal(g, f, color, pigment, height, width, mark) {
  const rows = contour.slice(0, 10).map(([z, w, h, lift]) => [z, w * 0.923, 9 + lift, h * 0.855]);
  rows.push([157, 43, 15, 43], [172, 0, 23, 26]);
  shell(g, f, rows, pigment, 10);
  shaft(g, f, height, width, pigment, 'sandals');
  for (let i = 0; i < 5; i++) {
    const r = 0.0123 - i * 0.00098;
    const z = [170, 166, 162, 155, 147][i];
    g.blob(
      f.sole(z),
      pigment,
      f.center(z) + f.sign * (-0.031 + i * 0.01735),
      0.028,
      f.a.z + z * 0.001 * f.reach,
      r,
      r * 0.89,
      0.022 - i * 0.001,
      6,
      4,
    );
  }
  mark('skin');
  strap(g, f, rows, 39, 10, 3, -f.sign * 28, color);
  strap(g, f, rows, 105, 11, 2.7, f.sign * 13, color);
  strap(g, f, rows, 124, 4, 3, f.sign * 13, 0x9e7745);
  mark('leather');
}

export function footwear(id, bones, pigment) {
  const g = new Anatomy(bones),
    ranges = [];
  const [height, width, color, kind = 'leather'] = styles[id];
  let from = 0;
  const mark = (finish) => {
    ranges.push([finish, from, g.indexCount]);
    from = g.indexCount;
  };
  for (const side of ['Left', 'Right']) {
    const f = last(bones, side, kind, id);
    outsole(g, f);
    mark('leather');
    if (kind === 'sandals') sandal(g, f, color, pigment, height, width, mark);
    else fitted(g, f, kind, color, height, width, mark);
  }
  return { mesh: g.geometry(), ranges };
}
