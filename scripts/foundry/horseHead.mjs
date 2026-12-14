const { sin, cos } = Math;
const head = 'Head',
  ink = 0x27221e;
const poll = [
  [0.789, 1.799, 0, 0],
  [0.83, 1.794, 0.092, 0.116],
  [0.902, 1.773, 0.133, 0.155],
  [0.954, 1.747, 0.143, 0.165],
  [1.002, 1.714, 0.134, 0.156],
  [1.049, 1.68, 0.119, 0.136],
  [1.117, 1.625, 0.091, 0.1],
  [1.183, 1.565, 0.084, 0.089],
  [1.237, 1.516, 0.094, 0.098],
  [1.267, 1.482, 0.1, 0.105],
  [1.295, 1.45, 0.089, 0.088],
  [1.316, 1.428, 0.063, 0.063],
  [1.327, 1.418, 0, 0],
];
export function horseHead(g, p, armoured) {
  // Muzzle and poll in planes normal to the bridge. Narrow the white
  // blaze below the brow and split the lower lip off at the mouth.
  g.strip(
    poll.length,
    20,
    (j, t) => {
      const [z, y, w, h] = poll[j],
        u = cos(t),
        v = sin(t);
      const blaze = !armoured && v > 0 && Math.abs(u) < (j < 5 ? 0.54 : 0.271);
      const coat = j > 9 ? 0x574039 : j === 9 ? 0x805d47 : blaze ? 0xeee0bd : v < -0.5 ? p.dark : p.coat;
      return g.point(
        w * u * (1 - 0.091 * v),
        y + h * v * 0.754,
        z + h * v * 0.657,
        coat,
        head,
        0.918 + 0.12 * v + 0.043 * sin(j + t * 6),
      );
    },
    false,
    'start end',
  );
  g.tube(
    head,
    0x684834,
    [
      [0, 1.492, 1.171, 0.048, 0.043],
      [0, 1.421, 1.208, 0.074, 0.054],
      [0, 1.393, 1.243, 0.073, 0.038],
      [0, 1.391, 1.286, 0.039, 0.011],
    ],
    10,
  );
  for (const side of [-1, 1]) {
    const s = side;
    g.eye(head, s, 0.13, 1.765, 1.029, 0.025, 0.498, 0x65361d, 0.438);
    g.tube(
      head,
      p.dark,
      [
        [s * 0.144, 1.743, 0.979, 0.004],
        [s * 0.143, 1.787, 1.003, 0.012],
        [s * 0.131, 1.795, 1.041, 0.013],
        [s * 0.116, 1.782, 1.069, 0.004],
      ],
      7,
    );
    g.tube(
      head,
      ink,
      [
        [s * 0.041, 1.389, 1.287, 0.003],
        [s * 0.066, 1.398, 1.258, 0.005],
        [s * 0.074, 1.425, 1.219, 0.005],
        [s * 0.066, 1.473, 1.171, 0.002],
      ],
      6,
    );
    g.blob(head, 0x211919, s * 0.088, 1.502, 1.31, 0.013, 0.031, 0.019, 9, 5, -s * 0.366);
    const ear = s > 0 ? 'LeftEar' : 'RightEar';
    const rows = [
      [0.063, 1.847, 0.906, 0.036, 0.039],
      [0.078, 1.904, 0.907, 0.048, 0.039],
      [0.103, 1.961, 0.932, 0.041, 0.036],
      [0.117, 2.002, 0.962, 0.026, 0.021],
      [0.125, 2.027, 0.978, 0, 0],
    ];
    g.strip(
      rows.length,
      11,
      (j, t) => {
        const [x, y, z, w, h] = rows[j],
          v = cos(t);
        return g.point(
          s * x + w * sin(t),
          y,
          z + h * (v - 1.345 * Math.max(0, v) ** 3) - (s > 0 ? 0.013 * j : 0),
          j > 3 ? p.stock : v > 0.47 ? 0x613321 : v > 0.15 ? p.coat : p.dark,
          [head, ear, Math.min(1, j * 0.47)],
        );
      },
      false,
      'end',
    );
  }
}
