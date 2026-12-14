import { Vector3 } from 'three';
import { Anatomy } from './anatomy.mjs';

const { sin, cos } = Math;
const broad = new Set(['villager', 'farmer', 'guard', 'knight', 'warrior', 'janissary', 'samurai', 'friar', 'templar']);
const gloves = {
  farmer: 0x835132,
  knight: 0x693f27,
  huskarl: 0x563a28,
  janissary: 0x614331,
  champion: 0x9b978f,
  veteran: 0x8f9190,
  arbalest: 0x795336,
  conquistador: 0x7f5337,
  horseman: 0x6c5441,
  camelRider: 0x67432f,
  templar: 0xafaca1,
};
const plated = new Set(['champion', 'veteran', 'templar']);

// Work along the outstretched arm, in mm from the wrist. The plate side
// faces up in the bind pose. Each successive section wraps into the palm.
function digit(g, point, shade, path, z, radius, scale, armor) {
  const end = path.at(-1),
    prev = path.at(-2);
  path.splice(-1, 0, [...end.slice(0, 3).map((p, k) => p * 0.704 + prev[k] * 0.296), prev[3] * 0.627]);
  const last = path.length - 1;
  g.strip(
    path.length,
    7,
    (i, t) => {
      const [u, v, w, r = 1] = path[i];
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(last, i + 1)];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const rib = radius * r * (armor && i === 3 ? 1.14 : i < 4 ? 1.062 : 1);
      const l = i === 4 ? 0.867 : i === 2 ? 1.043 : i === last ? 0.94 : 1;
      const highlight = i >= last - 2 && i < last && cos(t) > 0.376 ? 1.16 : 1;
      return point(
        u * scale - rib * sin(angle) * cos(t),
        v + rib * cos(angle) * cos(t),
        z + w + rib * 0.908 * sin(t),
        shade,
        l * highlight * (0.941 + 0.093 * cos(t)),
        1,
      );
    },
    point.flip,
    'start end',
  );
}

function sculpt(g, id, side, bones, pigment, ranges) {
  const first = g.indexCount;
  const hand = side + 'Hand',
    arm = side + 'ForeArm';
  const wrist = bones.find((b) => b.name === hand).getWorldPosition(new Vector3());
  const s = side === 'Left' ? 1 : -1;
  const metal = plated.has(id),
    big = broad.has(id),
    gloved = !!gloves[id];
  const size =
    {
      matron: 0.885,
      champion: 0.965,
      monk: 0.95,
      marksman: 0.947,
      arbalest: 0.947,
      chuKoNu: 0.947,
      conquistador: 0.947,
      templar: 1.175,
      veteran: 1.074,
    }[id] ?? 1;
  const riding = ['monk', 'horseman', 'rider', 'camelRider', 'conquistador'].includes(id);
  const grip =
    riding ||
    side === 'Right' ||
    ['guard', 'knight', 'pike', 'lancer', 'champion', 'archer', 'swordsman', 'huskarl', 'samurai', 'matron'].includes(
      id,
    );
  const hue = gloves[id] ?? pigment;
  const point = (u, v, w, color, light, bend) =>
    g.point(
      wrist.x + s * u * size * 0.001,
      wrist.y + v * size * 0.001,
      wrist.z + w * size * 0.001,
      color,
      bend === 1 ? hand : bend === 0 ? arm : [arm, hand, bend],
      light,
    );
  point.flip = s < 0;
  function section(rows, n) {
    // Axis points out along the arm. Reverse the ring for mirrored hands.
    g.strip(
      rows.length,
      n,
      (i, t) => {
        const [x, y, z, ry, rz, c, l, b] = rows[i];
        const r = Math.cos(t);
        return point(x, y + ry * r, z + rz * Math.sin(t), c, l * (0.919 + 0.088 * r), b);
      },
      s < 0,
    );
  }
  const thick = gloved ? 1.155 : 1;
  section(
    [
      [-98, 0, 0, big ? 34 : 24, big ? 45 : 33, hue, 0.907, 0],
      [-46, 0, 0, big ? 40 : 26, big ? 52 : 33, hue, 0.94, 0],
      [-17, 0, 0, 26 * thick, 35 * thick, hue, 0.94, 0.217],
      [-3, 0, 0, 21 * thick, 32 * thick, hue, 0.86, 0.639],
      [10, -0.6, 0, 21 * thick, 34 * thick, hue, 0.984, 0.936],
      [28, -2, 1, 22 * thick, 39 * thick, hue, 1, 1],
      [47, -3, 1, 19 * thick, 43 * thick, hue, 0.986, 1],
      [71, 0, 0, 16 * thick, 44 * thick, hue, 1.034, 1],
      [80, -1, 0, 14 * thick, 40 * thick, hue, 0.987, 1],
      [88, -1, 0, 9 * thick, 31 * thick, hue, 0.882, 1],
      [88, -1, 0, 0.72, 0.81, hue, 0.815, 1],
    ],
    13,
  );
  const spread = gloved ? 1.096 : 1;
  const curl = [
    [58, -1, 0, 0],
    [72, 3, 0, 1.161],
    [88, 1, 0, 1.073],
    [103, -9, 0, 1],
    [109, -23, 0, 0.943],
    [103, -36, 0, 0.95],
    [90, -43, 0, 0.872],
    [79, -40, 0, 0.775],
    [74, -37, 0, 0],
  ];
  // Leave room for the leather between the thumb and four hooked tips.
  const rein = [
    [58, -1, 0, 0],
    [72, 3, 0, 1.15],
    [91, 1, 0.1, 1.065],
    [107, -8, 0, 1.01],
    [112, -24, -0.5, 0.963],
    [106, -39, -1, 0.961],
    [92, -46, -1.6, 0.88],
    [77, -41, -1.7, 0.802],
    [70, -32, -1.5, 0],
  ];
  const rest = [
    [58, -1, 0, 0],
    [72, 3, 0, 1.15],
    [91, 0, 0, 1.048],
    [108, -4, 0, 0.98],
    [121, -12, 0, 0.918],
    [133, -27, 0, 0.911],
    [143, -43, 0, 0.859],
    [145, -53, 0, 0.746],
    [145, -60, 0, 0],
  ];
  for (let i = 0; i < 4; i++) {
    const z = (31 - i * 20.33) * spread;
    const reach = (grip ? [0.986, 1.029, 0.987, 0.91] : [0.993, 1.051, 0.984, 0.895])[i];
    const path = (riding ? rein : grip ? curl : rest).map(([x, y, w, r], j) => {
      const arc = Math.max(0, (j - 2) / 6);
      const cant = riding
        ? [-0.109, -0.042, 0.055, 0.112][i]
        : grip
          ? (i - 1.4) * 0.045
          : [-0.114, 0.019, 0.146, 0.277][i];
      const flex = arc * cant;
      return [
        71 + (x - 71) * cos(flex) + y * sin(flex),
        y * cos(flex) - (x - 71) * sin(flex),
        w + (grip ? arc * 0.13 : arc * 0.51) * (1.37 - i),
        r,
      ];
    });
    digit(g, point, hue, path, z, [11.76, 11.8, 11.2, 10.34][i] * spread, reach, metal);
  }
  const thumb = riding
    ? [
        [16, 0, 1, 0],
        [29, -7, 8, 1.337],
        [44, -14, 12, 1.114],
        [57, -23, 14, 1],
        [68, -36, 11, 0.956],
        [77, -43, 7, 0.921],
        [86, -45, 1, 0.792],
        [92, -43, -4, 0],
      ]
    : grip
      ? [
          [16, 0, 1, 0],
          [31, -6, 7, 1.363],
          [42, -14, 12, 1.118],
          [51, -24, 13, 0.99],
          [57, -35, 9, 0.925],
          [68, -42, 1, 0.893],
          [81, -43, -5, 0.757],
          [86, -43, -9, 0],
        ]
      : [
          [17, -1, 1, 0],
          [28, -6, 9, 1.35],
          [40, -13, 12, 1.196],
          [53, -23, 14, 0.997],
          [62, -31, 16, 0.935],
          [75, -38, 16, 0.972],
          [86, -42, 14, 0.806],
          [91, -43, 12, 0],
        ];
  digit(g, point, hue, thumb, 30, 13 * spread, 1, metal);
  const end = g.indexCount;
  ranges.push([metal ? 'metal' : gloved ? 'leather' : 'skin', first, end]);
  if (gloved || big || ['lancer', 'rider'].includes(id)) {
    const edge = metal ? 0xc5bba8 : gloved ? 0x9b6f49 : 0x62402d;
    const cuff = metal ? 0x737b80 : gloved ? hue : 0x765037;
    const H = big ? 51 : 36,
      D = big ? 65 : 46;
    section(
      [
        [-62, 0, 0, H - 8, D - 9, cuff, 0.716, 0],
        [-59, 0, 0, H + 2, D + 2, edge, 0.914, 0],
        [-53, 0, 0, H + 2, D + 2, edge, 1.083, 0],
        [-51, 0, 0, H, D, cuff, 0.933, 0],
        [-27, 0, 0, H - 4, D - 6, cuff, 0.979, 0.014],
        [-16, 0, 0, 34 * thick, 42 * thick, cuff, 1.03, 0.131],
        [-12, 0, 0, 34 * thick, 42 * thick, edge, 1, 0.19],
        [-10, 0, 0, 24 * thick, 30 * thick, cuff, 0.67, 0.216],
      ],
      13,
    );
    ranges.push([metal ? 'metal' : 'leather', end, g.indexCount]);
  }
}
export function hands(id, bones, pigment) {
  const g = new Anatomy(bones),
    ranges = [];
  for (const side of ['Left', 'Right']) sculpt(g, id, side, bones, pigment, ranges);
  return { mesh: g.geometry(), ranges };
}
