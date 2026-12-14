import { team, slate, trim } from './joinery.mjs';
const { cos, sin, min, max } = Math;
const bright = 0xb1bdc0,
  steel = 0x798a96,
  iron = 0x4b5861,
  edge = 0x959fa1;
const shade = 0x28313b,
  braid = 0xc4a064;
const clamp = (t) => min(1, max(0, t));

export function armPattern(g, p, side) {
  const sign = side === 'Left' ? 1 : -1;
  const a = side + 'Arm',
    b = side + 'ForeArm';
  const root = p.pose(a),
    elbow = p.pose(b),
    wrist = p.pose(side + 'Hand');
  const d = p.scale;
  // Measured along the outstretched arm. A row can dip over the
  // shoulder or sweep down the outside of the arm as the joint bends.
  function sleeve(rows, n = 12) {
    if (p.lean) n = Math.max(8, n - 2);
    g.strip(
      rows.length,
      n,
      (j, t) => {
        const [f, r, h, paint, sweep = 0] = rows[j];
        const lo = f < 1 ? root : elbow,
          hi = f < 1 ? elbow : wrist;
        const u = f < 1 ? f : f - 1;
        const x = lo.x + (hi.x - lo.x) * u + sign * sweep * cos(t);
        const y = lo.y + (hi.y - lo.y) * u;
        const z = lo.z + (hi.z - lo.z) * u;
        const bind = f < 0.89 ? a : f >= 1.1 ? b : [a, b, (f - 0.89) / 0.21];
        return g.point(x, y + cos(t) * r * d, z + sin(t) * h * d, paint, bind);
      },
      sign < 0,
      rows[0][1] === 0 ? 'start' : '',
    );
  }
  return { sleeve, root, elbow, joint: a, d };
}
export function arms(g, p, side, finish) {
  const { sleeve, root, elbow, joint: a, d } = armPattern(g, p, side);
  sleeve(
    [
      [-0.31, 40, 53, shade],
      [-0.05, 83, 93, iron],
      [0.37, 76, 73, iron],
      [0.63, 69, 68, shade],
      [0.95, 54, 62, iron],
      [1.14, 55, 56, shade],
      [1.78, 29, 30, iron],
    ],
    10,
  );
  finish('cloth');
  sleeve(
    [
      [-0.399, 0, 0, p.lean ? 0xa68354 : steel],
      [-0.323, 68, 74, p.lean ? 0xb7924e : steel],
      [-0.16, 94, 103, p.lean ? 0xe3c788 : edge],
      [0.02, 105, 114, p.lean ? 0xd2a355 : bright],
      [0.127, 106, 113, p.lean ? 0x97723f : steel],
      [0.26, 102, 111, steel, 16],
      [0.298, 104, 112, bright, 17],
      [0.313, 97, 105, iron, 18],
      [0.315, 80, 82, shade, 18],
      [0.342, 94, 100, steel, 18],
      [0.398, 95, 97, edge, 18],
      [0.413, 82, 85, iron, 19],
      [0.488, 86, 91, steel, 17],
      [0.512, 86, 91, bright, 17],
      [0.525, 68, 71, shade, 18],
    ],
    14,
  );
  sleeve(
    [
      [0.48, 70, 68, iron],
      [0.6, 76, 75, steel],
      [0.77, 68, 67, steel],
      [0.85, 71, 73, bright, -9],
      [0.881, 60, 64, iron, -10],
    ],
    10,
  );
  sleeve(
    [
      [0.89, 62, 68, shade],
      [0.93, 76, 73, bright],
      [1.018, 79, 74, steel],
      [1.078, 74, 72, iron],
      [1.12, 58, 55, edge],
    ],
    10,
  );
  sleeve(
    [
      [1.1, 53, 53, iron],
      [1.14, 67, 65, bright],
      [1.19, 68, 66, steel],
      [1.35, 64, 63, edge],
      [1.61, 50, 51, steel],
      [1.749, 44, 46, steel],
      [1.8, 36, 38, iron],
      [1.85, 31, 33, iron],
    ],
    11,
  );
  finish('metal');
  sleeve(
    [
      [0.186, 108, 114, slate, 12],
      [0.22, 108, 115, p.lean ? trim : team, 13],
      [0.262, 105, 114, slate, 14],
    ],
    14,
  );
  finish('cloth');
  sleeve(
    [
      [0.126, 107, 115, braid, 12],
      [0.165, 108, 115, braid, 12],
    ],
    14,
  );
  if (!p.lean) {
    for (const t of [-1.28, -0.84, -0.45, 0, 0.45, 0.84, 1.28]) {
      const x = root.x + (elbow.x - root.x) * 0.086;
      g.blob(a, braid, x, root.y + cos(t) * 106 * d, root.z + sin(t) * 113 * d, 5.1, 5.2, 5.2, 6, 3);
    }
  }
  finish('gold');
}

export function legs(g, p, side, finish) {
  const a = side + 'UpLeg',
    b = side + 'Leg';
  const hip = p.pose(a),
    knee = p.pose(b),
    ankle = p.pose(side + 'Foot');
  const d = p.scale;
  // Work in vertical order from the foot to the pelvis. The upper
  // boot already follows the shin, so the two rings stay concentric.
  const start = p.greave ?? (p.horse ? 115 : p.lean ? 164 : 158);
  function leg(rows, n = 12) {
    if (p.lean) n -= 2;
    g.strip(rows.length, n, (j, t) => {
      const [height, w, h, paint, sweep = 0, ridge = 0] = rows[j];
      const upper = height > knee.y;
      const lo = upper ? knee : ankle,
        hi = upper ? hip : knee;
      const u = clamp((height - lo.y) / (hi.y - lo.y));
      const x = lo.x + (hi.x - lo.x) * u,
        z = lo.z + (hi.z - lo.z) * u;
      const f = clamp((height - knee.y + 56) / 116);
      return g.point(
        x + w * d * sin(t),
        height + cos(t) * sweep,
        z + d * (h * cos(t) + ridge * max(0, cos(t)) ** 8),
        paint,
        f === 0 ? b : f === 1 ? a : [b, a, f],
      );
    });
  }
  const k = knee.y;
  leg(
    [
      [start, 31, 30, shade],
      [start + 28, 36, 37, iron],
      [start + 48, 41, 42, steel],
      [k - 192, 52, 51, edge, 0, 7],
      [k - 131, 59, 61, steel, 0, 9],
      [k - 80, 58, 61, iron, 0, 7],
      [k - 73, 62, 63, bright, 0, 8],
      [k - 52, 55, 56, shade],
      [k - 21, 58, 66, iron],
      [k + 8, 60, 64, shade],
      [k + 44, 64, 66, iron],
      [k + 68, 69, 73, steel, -7],
      [k + 85, 71, 76, bright, -7],
      [k + 93, 61, 66, iron, -7],
    ],
    12,
  );
  leg(
    [
      [k - 64, 58, 66, iron, 6],
      [k - 49, 69, 78, edge, 4, 8],
      [k - 23, 71, 84, steel, 4, 13],
      [k + 5, 71, 87, bright, 3, 17],
      [k + 34, 69, 82, steel, 0, 11],
      [k + 52, 66, 72, iron],
    ],
    11,
  );
  finish('metal');
  leg(
    [
      [k + 59, 55, 59, shade],
      [k + 98, 62, 65, iron],
      [k + 151, 73, 81, shade],
      [hip.y - 163, 77, 88, iron],
      [hip.y - 98, 69, 81, shade],
      [hip.y - 36, 56, 72, iron],
      [hip.y + 8, 48, 65, shade],
    ],
    10,
  );
  finish('cloth');
}

export function pants(g, p, side, finish) {
  const tan = 0xb68a54,
    oak = 0x714329;
  const hi = side + 'UpLeg',
    lo = side + 'Leg';
  const hip = p.pose(hi),
    knee = p.pose(lo),
    ankle = p.pose(side + 'Foot');
  const wool = p.breeches,
    b = p.boot;
  const stripes = [
    [b - 30, 43, 44, wool],
    [b + 5, 55, 55, wool],
    [b + 19, 69, 67, tan],
    [b + 35, 66, 65, oak],
    [465, 67, 68, wool],
    [485, 63, 67, wool],
    [519, 62, 74, wool],
    [556, 71, 82, wool],
    [649, 85, 99, wool],
    [731, 85, 101, wool],
    [834, 79, 84, wool],
    [898, 74, 72, wool],
  ];
  g.strip(stripes.length, 12, (i, t) => {
    const [y, w, d, c] = stripes[i];
    const a = y < knee.y ? ankle : knee,
      top = y < knee.y ? knee : hip;
    const k = (y - a.y) / (top.y - a.y);
    const x = (a.x + (top.x - a.x) * k) * min(1, 1 - (y - 660) / 488);
    const z = a.z + (top.z - a.z) * k;
    const f = max(0, min(1, (y - knee.y + 52) / 104));
    const fold = 1 + 0.033 * sin(t * 4 + i * 1.6);
    return g.point(
      x + w * sin(t) * fold,
      y,
      z + d * cos(t) * fold,
      c,
      f === 1 ? hi : f === 0 ? lo : [lo, hi, f],
      0.96 + 0.084 * cos(t * 3 + i),
    );
  });
  finish('cloth');
}
