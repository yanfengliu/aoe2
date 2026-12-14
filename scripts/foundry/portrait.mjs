import { haircut, facialHair, whiskers, shade } from './hair.mjs';
import { headwear, kerchief, collar } from './headwear.mjs';
import { Vector3, Color } from 'three';
import { Anatomy } from './anatomy.mjs';
const { sin, cos, abs, max, pow, exp } = Math;
const head = 'Head';

// Dimensions in millimetres in the local frame of the head. The first
// two dimensions are the jaw and cheek, followed by brow, nose, lips.
const people = {
  // complexion, hair, jaw, height, eye aperture, nose, width, relief,
  // vertical and forward offsets, hair coverage, beard
  villager: [0xc69a75, 0x665447, 0.95, 1.02, 1, 1.08, 1, 1, -21, 0, 'open', 'grey'],
  farmer: [0xb77e55, 0x43291e, 1.039, 0.933, 0.942, 1.068, 1.103, 1, -21, 0, 'cropped', 'brown'],
  guard: [0xc68c62, 0x442f20, 1.05, 1.034, 0.898, 1.148, 0.946, 1.034, -21, 0, 'cropped'],
  janissary: [0xc18e6d, 0x422825, 1.031, 0.994, 0.952, 1.131, 0.964, 1.052, -18, 0, 'cropped', 'long'],
  warrior: [0xb37854, 0x2b1c18, 0.974, 1.039, 0.865, 0.91, 1.031, 1.09, -19, -1, 'open'],
  friar: [0xb37753, 0x69412d, 0.982, 1.056, 0.897, 0.889, 1.066, 1.023, -16, -3, 'bald'],
  samurai: [0xb87e5d, 0x29231d, 0.98, 1, 0.8, 1.09, 1, 0.99, -21, 4, 'cropped', 'long'],
  champion: [0xdfae90, 0x947049, 0.926, 0.995, 1.125, 0.842, 0.966, 1, -11, 19, 'helmet'],
  monk: [0xca9873, 0x563521, 0.934, 1.124, 1.042, 0.969, 1.047, 1.02, 11, 16, 'open'],
  archer: [0xbc835e, 0x34251f, 1.036, 0.973, 0.865, 1.051, 1, 0.979, 2, 7, 'helmet', 'long'],
  pike: [0xd3aa87, 0x3e271b, 1, 0.937, 0.988, 1.017, 0.98, 0.964, -4, 4, 'helmet'],
  matron: [0xc7967a, 0x78624b, 1.035, 1.014, 1.056, 0.865, 1.06, 0.961, 2, 4, 'cap'],
  huskarl: [0xc99270, 0x492a1b, 1.088, 1.034, 0.937, 1.103, 1.039, 1.072, 16, 14, 'cropped', 'brown'],
  woad: [0xd29c7e, 0x83391d, 0.968, 1.033, 0.991, 1.119, 1.009, 1.066, 19, 17, 'open', 'long'],
  berserker: [0xbd8663, 0x8d6031, 1.075, 1.034, 0.892, 0.987, 1.029, 1.042, 18, 15, 'open', 'brown'],
  swordsman: [0xc18a64, 0x653e26, 1.013, 1.056, 1.01, 1.087, 1.04, 1.077, 18, 15, 'open', 'brown'],
  arbalest: [0xd4a47a, 0x60381d, 1.064, 0.984, 0.802, 1.038, 0.98, 0.957, -3, 8, 'helmet', 'short'],
  chuKoNu: [0xc98f60, 0x231b16, 0.929, 0.957, 0.822, 0.896, 1.008, 0.949, 0, 6, 'cropped', 'short'],
  conquistador: [0xb97b56, 0x402419, 1.082, 1.029, 0.94, 1.143, 0.98, 0.986, -5, 7, 'helmet', 'brown'],
  marksman: [0xc99774, 0x51301d, 0.984, 0.916, 0.928, 0.95, 0.956, 0.955, -1, 8, 'cropped'],
  horseman: [0xd3a079, 0x5d3924, 1.049, 0.954, 0.887, 1.012, 0.986, 0.957, 3, 9, 'helmet', 'brown'],
  camelRider: [0x935838, 0x27221c, 1.027, 0.971, 1.052, 1.076, 0.984, 0.961, 9, 3, 'helmet', 'short'],
  lancer: [0xcd9162, 0x563727, 0.989, 0.964, 0.845, 0.867, 1.003, 0.962, -4, 13, 'cropped'],
  rider: [0xb67c56, 0x261a15, 1.09, 0.961, 0.834, 1.149, 1.049, 0.99, 5, 8, 'helmet', 'long'],
};
export const complexion = (id) => people[id]?.[0] ?? 0xb47a51;
export const bespoke = (id) => Object.hasOwn(people, id);
const profile = [
  // height, cheek width, back, front, planes at the eye, nose
  [-37, 0, 48, 48, 0, 0],
  [-34, 31, 12, 81, 0, 0],
  [-28, 47, -12, 84, 0, 0],
  [-19, 56, -20, 90, 0, 0],
  [-8, 64, -34, 91, 0, 0],
  [2, 68, -43, 88, 0, 0],
  [11, 69, -57, 91, 0, 0],
  [21, 71, -65, 89, 0, 0],
  [32, 74, -73, 88, 1, 1],
  [37, 76, -82, 88, 2, 8],
  [41, 77, -84, 88, 2, 18],
  [46, 78, -86, 89, 3, 25],
  [51, 79, -87, 90, 3, 24],
  [59, 81, -93, 91, 3, 18],
  [68, 82, -95, 92, 0, 13],
  [75, 82, -95, 91, -4, 9],
  [81, 81, -95, 90, -4, 8],
  [87, 81, -94, 91, -1, 7],
  [94, 82, -94, 95, 1, 2],
  [101, 83, -93, 95, 2, 0],
  [112, 84, -91, 93, 0, 0],
  [125, 84, -86, 89, 0, 0],
  [139, 81, -80, 84, 0, 0],
  [153, 76, -74, 78, 0, 0],
  [166, 66, -63, 69, 0, 0],
  [176, 54, -49, 58, 0, 0],
  [184, 34, -28, 43, 0, 0],
  [189, 0, 5, 5, 0, 0],
];
function skull(g, skin, jaw, nose) {
  g.strip(
    profile.length,
    40,
    (i, t) => {
      const [y, w, back, front, eye, bridge] = profile[i];
      t -= 0.403 * sin(t);
      const c = cos(t);
      const x = w * sin(t) * (y < 25 ? jaw : 1);
      const u = abs(x);
      let z = c > 0 ? front * pow(c, 0.67) : back * abs(c);
      if (c > 0) {
        z +=
          eye * exp(-(((u - 36) / 19) ** 2)) +
          bridge * nose * exp(-((u / 14.6) ** 2)) +
          exp(-(((y - 44) / 6) ** 2)) * 10.1 * exp(-(((u - 11.7) / 7) ** 2));
        if (y < 37) z -= 4 * exp(-(((u - 30) / 8) ** 2));
      }
      const warmth = c > 0 && y > 28 && y < 70 && u > 32 && u < 64;
      const light = y < 0 ? 0.82 + y / 170 : y < 33 ? 0.884 : y > 65 && y < 88 && u > 22 && u < 55 ? 0.863 : 0.96;
      return g.point(x, y, z, warmth ? shade(skin, 0.966) : skin, head, light * (0.943 + 0.064 * c));
    },
    false,
    'start end',
  );
  const rings = [
    [-122, 71, 66],
    [-91, 60, 54],
    [-67, 54, 48],
    [-31, 46, 48],
    [15, 48, 52],
    [35, 43, 44],
  ];
  g.strip(rings.length, 17, (j, t) => {
    const [y, w, d] = rings[j];
    return g.point(
      w * sin(t),
      y,
      d * cos(t) - 8,
      skin,
      ['Neck', head, Math.min(1, j * 0.24)],
      0.73 - 0.26 * max(0, cos(t)) + 0.026 * j,
    );
  });
}
function eyes(g, skin, hair, side, aperture, mood, landmarks) {
  const expression = mood * 0.493;
  const white = 0xb59d84,
    brow = shade(hair, 0.967),
    crease = shade(skin, 0.424);
  const center = 34;
  // One almond-shaped opening per side bounded by lids that turn
  // from the inside corner of the eye toward the temple.
  const spot = (x, y) => 87 - 0.382 * x - 0.017 * x * x - 0.049 * y * y;
  const almond = [
    [1.312, 11.6, skin, -1],
    [1.17, 9.3, shade(skin, 0.816), 1],
    [1.052, 6.698, crease, 1.39],
    [1, 5.314, white, 0.742],
    [0.638, 3.76, white, 1.255],
    [0, 0, white, 1.538],
  ];
  g.strip(
    almond.length,
    18,
    (j, t) => {
      const [width, height, hue, d] = almond[j];
      const x = 16.3 * width * cos(t),
        v = sin(t);
      const y = aperture * 0.832 * height * v * (0.961 - 0.016 * abs(x)) * (v < 0 ? 0.813 : 1);
      const color = j === 2 && v < 0 ? shade(skin, 0.722) : hue;
      const point = g.point(
        (center + x) * side,
        78 + 0.051 * x + y,
        spot(x, y) + d,
        color,
        head,
        v > 0.1 ? 0.876 : 0.958,
      );
      if (hue === white) landmarks.add(point);
      return point;
    },
    side < 0,
    'end',
  );
  const iris = [
    [6.42, 0x38291c],
    [5.57, 0x56402a],
    [3.75, 0x362718],
    [3.21, 0x150e0b],
    [0, 0x180e0b],
  ];
  g.strip(
    iris.length,
    14,
    (j, t) => {
      const [r, color] = iris[j],
        x = r * cos(t) - 0.677,
        y = r * sin(t) * 0.759 + 0.942;
      return g.point((center + x) * side, 78 + y, spot(x, y) + 1.899, color, head);
    },
    side < 0,
    'end',
  );
  g.blob(head, 0xf1d6a8, 32 * side - 1.6, 80.06, spot(-2, 2) + 2.763, 1.21, 1.037, 0.776, 6, 4);
  g.tube(
    head,
    brow,
    [
      [14 * side, 98 - expression * 4, 94, 1],
      [21 * side, 98 - expression * 4, 95, 3.4],
      [34 * side, 98, 91, 3.9],
      [45 * side, 100 + expression * 2.6, 86, 3.62],
      [53 * side, 98 + expression * 2, 81, 2.76],
      [65 * side, 93, 68, 0.5],
    ],
    7,
  );
}
function features(g, skin, hair, aperture, nose, id, landmarks) {
  const expression =
    {
      villager: -0.76,
      guard: 1.14,
      archer: 1.133,
      samurai: 1.06,
      lancer: 0.929,
      camelRider: 1.04,
      horseman: -0.693,
      warrior: 1.13,
      rider: 1.35,
      monk: -0.568,
      friar: -0.87,
      swordsman: 0.44,
      champion: 0.24,
      marksman: 0.84,
      arbalest: 1.116,
      chuKoNu: -0.73,
      conquistador: 1.31,
      pike: 0.758,
    }[id] ?? 0;
  const corner =
    14 +
    ({ matron: 2.768, monk: 1.8, friar: 1.1, swordsman: 2.5, villager: -1.3, guard: -2.7, warrior: -3.3 }[id] ?? 0);
  for (const side of [-1, 1]) {
    eyes(g, skin, hair, side, aperture, expression, landmarks);

    g.blob(head, shade(skin, 0.32), side * 9.4, 40.7, 101 + 4.3 * nose, 3.735, 1.82, 2.576, 7, 4, 0.2 * side);
    g.blob(head, skin, side * 82, 61, 6, 13, 27, 15, 10, 7, -0.177 * side);
    g.blob(head, shade(skin, 0.521), side * 88, 63, 15, 6.5, 16, 5, 9, 5, -0.123 * side);
  }

  const lip = new Color(skin).lerp(new Color(0x86392c), 0.416).getHex();
  for (const upper of [true, false]) {
    const h = upper ? 19 : 11;
    g.tube(
      head,
      upper ? shade(lip, 0.816) : lip,
      [
        [-26, corner, 83, 1],
        [-18, h * 0.46 + 7, 88, 2.59],
        [-7, h, 92, 3.746],
        [0, upper ? 17 : 10, 92.7, 3.075],
        [7, h, 92, 3.746],
        [18, h * 0.46 + 7, 88, 2.59],
        [26, corner, 83, 1],
      ],
      8,
    );
  }
  const mouth = g.indexCount;
  g.tube(
    head,
    0x5f3429,
    [
      [-25, corner, 84, 1.2],
      [-14, 14.1, 92, 1.348],
      [0, 14.2, 94, 1.087],
      [14, 14.1, 92, 1.348],
      [25, corner, 84, 1.2],
    ],
    6,
  );
  return mouth;
}

export function portrait(id, bones) {
  const [skin, hair, jaw, height, aperture, nose, width, depth, up, forward, cut, beard] = people[id];
  const g = new Anatomy(bones);
  skull(g, skin, jaw, nose);
  // Only used in the bake. Retain both sides of each eye opening
  // and the seam between the lips when reducing the head.
  const landmarks = new Set();
  const mouth = features(g, skin, hair, aperture, nose, id, landmarks);
  const skinEnd = g.indexCount;
  if (cut !== 'bald')
    haircut(
      g,
      id === 'villager' ? 0xa68c70 : id === 'champion' ? 0xc39d5e : id === 'matron' ? 0xbcb1a2 : hair,
      cut !== 'open',
      cut === 'helmet' || cut === 'cap',
      profile,
    );
  if (beard === 'brown' || beard === 'grey') facialHair(g, beard === 'grey' ? 0x967957 : hair, beard === 'grey');
  if (beard === 'short' || beard === 'long') whiskers(g, hair, beard === 'long');
  if (id === 'matron') g.blob(head, 0xa89482, 0, 40, -133, 58, 51, 67, 12, 9);
  const hairEnd = g.indexCount;
  if (id === 'matron') kerchief(g);
  collar(g, id);
  if (id === 'guard' || id === 'farmer') headwear(g, id);
  const geometry = g.geometry();
  const p = bones.find((b) => b.name === head).getWorldPosition(new Vector3());
  geometry.scale(0.001 * width, 0.001 * height, 0.001 * depth).translate(p.x, p.y + 0.001 * up, p.z + 0.001 * forward);
  for (const i of geometry.index.array.subarray(mouth, skinEnd)) landmarks.add(i);
  return { face: geometry, skin: skinEnd, hair: hairEnd, landmarks };
}
