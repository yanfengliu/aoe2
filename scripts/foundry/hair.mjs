import { Color } from 'three';
const { sin, cos, abs, pow, max } = Math;
const head = 'Head';
export const shade = (color, amount) => new Color(color).multiplyScalar(amount).getHex();
export function haircut(g, hair, cropped, covered, profile) {
  // Interpolate the same cross sections as the skull. Extending the
  // roots along the local outward direction keeps the temples covered.
  const point = (t, v, extra = 0) => {
    const c = cos(t),
      s = sin(t);
    const start =
      c > 0
        ? 58 + (covered ? 64 : cropped ? 71 : 78) * pow(c, 0.536) + 4 * cos(t * 6.41) - 4 * sin(t * 4)
        : 58 + 69 * c;
    const y = start + (189 - start) * v;
    let j = 1;
    while (j < profile.length - 1 && profile[j][0] < y) j++;
    const f = (y - profile[j - 1][0]) / (profile[j][0] - profile[j - 1][0]);
    const sample = (i) => profile[j - 1][i] * (1 - f) + profile[j][i] * f;
    const radius =
      (covered ? 7.5 : cropped ? 6.4 : 11.5) +
      extra +
      sin(7 * t + 3 * v) * 2 * (1 - v) -
      (covered ? Math.min(1, v * 3.1) * 2.016 : 0);
    const w = sample(1) + radius * (1 - v * v);
    const front = sample(3) + radius * (1 - v * v);
    const rear = Math.min(sample(2), -81 + max(0, y - 108)) - (1 - v * v) * radius;
    const z = c > 0 ? front * pow(c, 0.654) : rear * abs(c);
    return [w * s - 5 * v, y + radius * v, z];
  };
  g.strip(
    13,
    34,
    (j, t) => {
      const [x, y, z] = point(t, Math.max(0, j - 1) / 11, j === 0 ? -16 : 0);
      return g.point(x, y, z, hair, head, 0.797 + 0.023 * j + 0.032 * sin(t * 10));
    },
    false,
    'end',
  );
  for (let k = 0; k < (cropped ? 24 : 58); k++) {
    const t = (6.283 * k) / (cropped ? 24 : 58);
    const curl = 0.194 + 0.132 * cos(t * 7) + 0.176 * sin(t * 2);
    const light = 1 + 0.147 * sin(11 * t) + 0.113 * cos(3 * t);
    const dye = shade(hair, light);
    const length = (cropped ? 0.32 : 0.623) + 0.137 * cos(t * 19);
    const a = 0.076 + 0.029 * sin(k * 71);
    const tip = (covered ? -0.063 : -0.094) + 0.046 * cos(k * 4.477);
    const pose = (u, w, h, v = 1) =>
      g.point(...point(t + curl * sin(u * 2.48) + w * a, u * length + tip, h), dye, head, v);
    const p = pose(0, 0, -0.418, 0.794);
    const l = pose(0.353, -1, -2.07),
      r = pose(0.353, 1, -2.07);
    const crest = pose(0.295, 0.063, cropped ? 1.38 : 5.94, 1.04);
    const q = pose(0.933, 0.7, -0.76),
      b = pose(0.96, -0.73, -1.16);
    g.face(p, r, crest);
    g.face(p, crest, l);
    g.face(l, crest, b);
    g.face(crest, q, b);
    g.face(crest, r, q);
  }
}
export function facialHair(g, hair, long) {
  const length = long ? 47 : 23;
  for (let k = 0; k < 31; k++) {
    const u = (k - 15) / 15,
      a = u * 1.477;
    const x = 68 * sin(a),
      z = 92 * pow(cos(a), 0.714),
      q = abs(u);
    const y = 2 + 65 * q ** 3 + 7.3 * sin(6 * q);
    const size = length * (0.53 + 0.499 * cos(a)) + 4 * cos(12 * u);
    const brim = -15 + 25 * q * q - size + 6.5 * sin(k * 4.651);
    const hue = shade(hair, 0.97 + 0.172 * sin(k * 1.547));
    g.tube(
      head,
      hue,
      [
        [x * 0.987, y, z - 7, 5.716],
        [x * 1.073, y * 0.68 - 1, z + 2, 8.576],
        [x * 1.011, -13 + 24 * q * q, z + 1, 8.784],
        [x * 0.95 + 6 * sin(k * 12.8), brim * 0.727 + 0.098 * y, z * 0.989 - 3 + 4 * cos(4 * k), 8.83],
        [x * 0.71 + 7 * sin(k * 3), brim, z * 0.85, 1.21],
      ],
      5,
    );
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const c = shade(hair, 1 + 0.144 * k);
      g.tube(
        head,
        c,
        [
          [side * 2, 31 - k * 1.52, 90 + k * 0.64, 3.16],
          [side * 15, 30 - k * 2.17, 94 + k * 0.76, 4],
          [side * 28, 21 - k * 2.29, 88 + k * 0.742, 5],
          [side * 34, 13 - k * 2.53, 87, 3],
          [side * 36, 2 - k * 2, 86, 1.148],
        ],
        5,
      );
    }
  }
}
export function whiskers(g, hair, long) {
  const pigment = shade(hair, 0.916);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const dye = shade(hair, 0.927 + 0.095 * k);
      g.tube(
        head,
        dye,
        [
          [side * 1.2, 30 - k * 2, 92, 3.5],
          [side * 14, 29 - k * 2.4, 93, 4],
          [side * 27, 23 - k * 2.78, 91, 4.5],
          [side * 32, 11 - k * 4, 87, 3.969],
          [side * 39, 3 - k * 3, 82, 1.29],
          [side * 37, -3 - k * 3, 79, 0.39],
        ],
        7,
      );
    }
  }
  if (long) {
    for (let i = -4; i <= 4; i++) {
      g.tube(
        head,
        pigment,
        [
          [i * 5, -1, 84, 3],
          [i * 5.86, -12, 89, 6],
          [i * 5, -27, 82, 6],
          [i * 3.09, -43, 73, 5],
          [i * 1.75, -83 + 6 * abs(i) + 3 * sin(i * 4), 61, 1],
        ],
        6,
      );
    }
  }
}
