import { handPiece, studioPart, studioPiece } from './regaliaTrim.mjs';
const { sin, cos, min, max } = Math;
const brown = 0x66422c,
  edge = 0x352821,
  binding = 0x98704a,
  forest = 0x314931,
  green = 0x446343,
  brass = 0xb48241;
export function cap(g, p, finish) {
  const root = p.pose('Head');
  const c = p.long ? green : brown,
    d = p.long ? forest : edge;
  const rings = [
    [-55, 89, 88, d, -18],
    [-47, 113, 119, c, -33],
    [-33, 112, 125, p.long ? 0x52643b : binding, -29],
    [-12, 120, 122, c, -34],
    [32, 121, 120, c, -25],
    [68, 116, 119, d, -18],
    [89, 118, 122, c, -9],
    [104, 120, 127, p.long ? 0x798557 : binding, -5],
    [114, 118, 122, d, -6],
    [125, 111, 116, c, -1],
    [146, 109, 125, c, 3],
    [171, 104, 112, c, 2],
    [195, 82, 94, c, -11],
    [212, 57, 70, d, -29],
    [217, 29, 39, c, -61],
    [218, 0, 0, c, -77],
  ];
  g.strip(
    rings.length,
    26,
    (i, t) => {
      const [y, w, r, hue, z] = rings[i];
      const front = max(0, cos(t));
      const lift = max(0, 144 - y) * min(1, front * 1.72) * 0.813;
      const droop = cos(t * 2 + 0.27) * 2 + sin(t + 0.25) * 3;
      const pleat = (i === rings.length - 1 ? 0 : p.long ? 5 : 3) * cos(7 * t + 0.43 * i);
      const wiggle = p.long ? 0.004 * max(0, y - 119) ** 2 : 0;
      return g.point(
        root.x + (w + pleat) * sin(t),
        root.y + y + lift + (i === rings.length - 1 ? 0 : droop),
        root.z + z + (r + pleat) * cos(t) - wiggle * 0.29,
        hue,
        'Head',
        0.922 + 0.021 * pleat,
      );
    },
    false,
    'end',
  );
  finish(p.long ? 'cloth' : 'leather');
}

export function caseBelt(g, p, finish) {
  const centers = [
    [-163, 989, 83],
    [-132, 1052, 92],
    [-76, 1129, 122],
    [-23, 1201, 137],
    [49, 1293, 165],
    [113, 1362, 146],
    [155, 1418, 92],
    [166, 1442, 32],
    [159, 1443, -63],
    [129, 1392, -132],
    [57, 1317, -161],
    [-24, 1202, -171],
    [-148, 1001, -111],
  ];
  const rows = centers.map(([x, y, z]) => [x, y, p.depth(y) + z, 22, 7, p.spine(y)]);
  g.tube('Spine2', edge, rows, 9);
  finish('leather');
  const pin = studioPart('forest-ranger', 'LeafClasp');
  studioPiece(g, pin, 'Spine2', (_m, c) => (q) => [
    q.x * 292 + 39,
    q.y * 294 + 1284,
    183 + q.z * 363,
    c === 0xa87843 ? brass : 0x305240,
  ]);
  finish('gold');
}
export function details(g, p, root, finish) {
  const left = p.pose('LeftForeArm');
  const cuff = studioPart('falconer-armored-gauntlet', 'CuffGuard');
  for (const metal of [false, true]) {
    studioPiece(g, cuff, 'LeftForeArm', (_, c) => {
      if (metal !== (c === 0x9aaba9 || c === 0x161c20)) return;
      const tint = c === 0xd49a3c ? binding : c === 0x6b4228 ? edge : c === 0x161c20 ? 0x363230 : brass;
      return (q) => [left.x + 127 + q.y * 361, left.y + q.x * 268 - 7, left.z + 46 + q.z * 174 - q.x * q.x * 705, tint];
    });
    finish(metal ? 'gold' : 'leather');
  }
  const bag = studioPart('ranger-quiver-harness', 'BeltPouch');
  studioPiece(g, bag, 'Hips', (_m, c) => (q) => [
    -158 + q.x * 445 - q.z * 191,
    893 + q.y * 423,
    127 + q.x * 257 + q.z * 288,
    c === 0x9aaba9 ? binding : 0x573923,
  ]);
  finish('leather');
  handPiece(g, root, 'attach-lefthand-mesh', 'LeftHand');
  finish('wood');
}
