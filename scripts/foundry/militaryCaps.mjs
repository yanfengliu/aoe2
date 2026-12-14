import { Headdress } from './headcloth.mjs';
import { recipe } from './studio.mjs';
import { slate, team, trim } from './joinery.mjs';

const gold = 0xffbe48,
  brass = 0xc88e40;
export function courtCap() {
  const g = new Headdress(-0.006, 0.018);
  const linen = 0xffebca;
  // Bend the crown back into the train, flattening the seam above the neck.
  const rows = [
    [0.088, 0.09, 0.1, 0.014],
    [0.116, 0.113, 0.127, 0.014],
    [0.166, 0.116, 0.126, 0.01],
    [0.219, 0.114, 0.124, -0.001],
    [0.281, 0.113, 0.123, -0.022],
    [0.328, 0.108, 0.119, -0.044],
    [0.35, 0.101, 0.114, -0.059],
    [0.359, 0.084, 0.103, -0.081],
    [0.366, 0.051, 0.076, -0.107],
    [0.369, 0, 0, -0.115],
  ];
  g.strip(
    rows.length,
    32,
    (j, a) => {
      const [y, w, d, z] = rows[j];
      const r = 1 + 0.02 * Math.cos(9 * a - 0.23 * j) + 0.015 * Math.sin(a * 4);
      return g.point(
        g.x + r * w * Math.sin(a),
        y,
        z + d * Math.cos(a) * r,
        linen,
        'Head',
        0.93 + 0.076 * Math.sin(a * 9 - 0.23 * j),
      );
    },
    false,
    'end',
  );
  g.ribbon(
    [
      [0, 0.342, -0.117, 0.076, 0],
      [0, 0.317, -0.146, 0.089, 0],
      [0, 0.278, -0.153, 0.104, 0.003],
      [-0.001, 0.215, -0.136, 0.106, 0.003],
      [-0.005, 0.13, -0.127, 0.101, 0.008],
      [-0.01, 0.062, -0.137, 0.11, 0.009],
      [-0.006, -0.014, -0.155, 0.117, 0.005],
      [0, -0.077, -0.173, 0.12, -0.008],
      [0.002, -0.126, -0.184, 0.12, -0.012],
    ],
    linen,
    1,
  );
  g.welt(0.118, 0.115, 0.131, 0.018, slate, 0, 0.007);
  for (let i = 0; i < 3; i++)
    g.welt(
      0.102 + 0.016 * i,
      0.118,
      0.133,
      0.0115,
      [slate, team, team, i === 2 ? trim : team, team, team, slate],
      -0.006,
      0.006,
      i % 2 ? 0.014 : -0.009,
    );
  g.tube(
    'Head',
    brass,
    [
      [g.x, 0.108, 0.15, 0.018, 0.008],
      [g.x, 0.17, 0.14, 0.018, 0.011],
      [g.x, 0.255, 0.117, 0.015, 0.01],
      [g.x, 0.305, 0.098, 0.011, 0.01],
      [g.x, 0.318, 0.077, 0.004],
    ],
    10,
  );
  g.tube('Head', gold, [
    [g.x, 0.109, 0.159, 0.003],
    [g.x, 0.166, 0.152, 0.005],
    [g.x, 0.255, 0.127, 0.004],
    [g.x, 0.308, 0.104, 0.002],
  ]);
  g.stud(gold, g.x, 0.129, 0.158, 0.031, 0.037, 0.01, 12);
  g.stud(team, g.x, 0.13, 0.166, 0.02, 0.025, 0.008);
  return g.mesh();
}
export function northernCap() {
  const g = new Headdress(-0.008, 0.032);
  const steel = 0x88949e,
    black = 0x435060,
    silver = 0xb1babe;
  const rows = [
    [0.096, 0.112, 0.129],
    [0.143, 0.121, 0.142],
    [0.167, 0.12, 0.14],
    [0.2, 0.109, 0.13],
    [0.234, 0.087, 0.104],
    [0.266, 0.056, 0.067],
    [0.29, 0.029, 0.036],
    [0.314, 0.009, 0.01],
    [0.316, 0, 0],
  ];
  function sample(i, t, off = 0) {
    const [y, x, z] = rows[i];
    return [g.x + (x + off) * Math.sin(t), y + (i < 3 ? 0.016 : 0) * Math.cos(t), g.z + (z + off) * Math.cos(t)];
  }
  g.strip(
    rows.length,
    32,
    (i, t) => g.point(...sample(i, t), steel, 'Head', 0.94 + 0.057 * Math.sin(t * 8)),
    false,
    'end',
  );
  for (let j = 0; j < 8; j++) {
    const t = (Math.PI / 4) * j;
    g.tube(
      'Head',
      j % 2 ? black : silver,
      rows.slice(1, 8).map((_, i) => [...sample(i + 1, t), 0.008 - 0.0007 * i]),
    );
  }
  for (const side of [-1, 1]) {
    g.strip(
      5,
      12,
      (i, a) => {
        const [x, y, z, w] = [
          [0.086, -0.054, 0.052, 0.008],
          [0.099, -0.032, 0.052, 0.029],
          [0.11, 0.03, 0.038, 0.056],
          [0.12, 0.086, 0.031, 0.058],
          [0.111, 0.127, 0.027, 0.047],
        ][i];
        return g.point(
          g.x + side * (x + 0.009 * Math.sin(a) - 0.022 * Math.pow(Math.cos(a), 2)),
          y,
          z + w * Math.cos(a),
          black,
          'Head',
        );
      },
      side < 0,
    );
  }
  const guard = recipe('royal-guard').getObjectByName('GuardShako');
  const strap = guard.children.find((part) => part.geometry?.type === 'TubeGeometry').geometry.parameters.path;
  g.tube(
    'Head',
    brass,
    strap.getPoints(18).map((p) => {
      const t = Math.atan2(p.x, p.z);
      return [g.x + Math.sin(t) * 0.131, 0.13 + 0.076 * p.y + 0.019 * Math.cos(t), g.z + Math.cos(t) * 0.151, 0.004];
    }),
  );
  g.welt(0.116, 0.12, 0.14, 0.022, black, 0, 0.019);
  g.welt(0.133, 0.126, 0.146, 0.006, gold, 0, 0.019);
  for (let j = 0; j < 16; j++) {
    const a = (j * Math.PI) / 8;
    g.stud(
      gold,
      g.x + 0.131 * Math.sin(a),
      0.112 + 0.019 * Math.cos(a),
      g.z + 0.151 * Math.cos(a),
      0.006,
      0.006,
      0.006,
      6,
    );
  }
  g.tube(
    'Head',
    silver,
    [
      [g.x, 0.046, 0.17, 0.016, 0.009],
      [g.x, 0.06, 0.173, 0.011, 0.009],
      [g.x, 0.132, 0.184, 0.012, 0.009],
      [g.x, 0.179, 0.172, 0.015, 0.008],
      [g.x, 0.207, 0.153, 0.009, 0.008],
    ],
    8,
  );
  g.stud(brass, g.x, 0.295, g.z, 0.031, 0.018, 0.034, 12);
  return g.mesh();
}

export function hideCap() {
  const g = new Headdress(-0.007, 0.037);
  const russet = 0x805031,
    shadow = 0x50331f,
    seam = 0xbe884e;
  const rows = [
    [0.112, 0.104, 0.116],
    [0.125, 0.118, 0.138],
    [0.166, 0.114, 0.126],
    [0.205, 0.097, 0.105],
    [0.227, 0.063, 0.078],
    [0.237, 0.035, 0.044],
    [0.24, 0, 0],
  ];
  function point(i, t, r = 0) {
    const [y, w, d] = rows[i];
    return [g.x + (w + r) * Math.sin(t), y + 0.014 * Math.cos(t) * (1 - i / 6), g.z + (d + r) * Math.cos(t)];
  }
  g.strip(
    rows.length,
    24,
    (j, t) => g.point(...point(j, t), russet, 'Head', 0.94 + 0.12 * Math.cos(t * 6 - 0.31)),
    false,
    'end',
  );
  g.welt(0.126, 0.114, 0.137, 0.016, shadow, 0, 0.014);
  g.welt(0.143, 0.115, 0.134, 0.005, seam, 0, 0.012);
  for (let k = 0; k < 6; k++) {
    const angle = (k * Math.PI) / 3;
    g.tube(
      'Head',
      shadow,
      rows.slice(1).map((_, j) => [...point(j + 1, angle, 0.002), 0.0034]),
      5,
    );
    g.stud(
      0xffbe48,
      g.x + 0.124 * Math.sin(angle),
      0.123 + 0.014 * Math.cos(angle),
      g.z + 0.146 * Math.cos(angle),
      0.006,
      0.006,
      0.006,
      6,
    );
  }
  g.stud(shadow, g.x, 0.24, g.z, 0.019, 0.011, 0.021);
  return g.mesh();
}
