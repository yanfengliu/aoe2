import { team, trim, slate } from './joinery.mjs';
import { iron } from './saddlery.mjs';
const spine = 'Spine',
  chest = 'Chest',
  wood = 0x663b23,
  dark = 0x44291a,
  burnished = 0xc59243,
  gold = 0xf3c770;
const { cos, sin } = Math;
function dais(g, finish) {
  const square = (u) => Math.sign(u) * Math.abs(u) ** 0.428;
  function plinth(rows) {
    g.strip(
      rows.length,
      12,
      (i, t) => {
        const [y, w, h, tint] = rows[i];
        return g.point(w * square(sin(t)), y, -0.481 + h * square(cos(t)), tint, spine);
      },
      false,
      'start end',
    );
  }
  finish('wood', () => {
    plinth([
      [2.821, 0, 0, dark],
      [2.828, 0.471, 0.537, dark],
      [2.928, 0.466, 0.523, wood],
      [2.98, 0.459, 0.517, wood],
      [3.041, 0.391, 0.473, dark],
      [3.194, 0.345, 0.418, wood],
      [3.286, 0.302, 0.394, wood],
      [3.337, 0.291, 0.344, dark],
      [3.363, 0, 0, wood],
    ]);
  });
  finish('cloth', () => {
    plinth([
      [3.299, 0, 0, slate],
      [3.327, 0.297, 0.381, slate],
      [3.36, 0.308, 0.388, trim],
      [3.403, 0.296, 0.37, team],
      [3.52, 0.276, 0.341, team],
      [3.598, 0.238, 0.324, slate],
      [3.633, 0, 0, slate],
    ]);
  });
  finish('leather', () => {
    g.tube(
      spine,
      wood,
      [
        [-0.292, 3.425, -0.762, 0.045],
        [-0.262, 3.651, -0.789, 0.069],
        [-0.152, 3.753, -0.802, 0.08],
        [0, 3.788, -0.817, 0.08],
        [0.152, 3.753, -0.802, 0.08],
        [0.262, 3.651, -0.789, 0.069],
        [0.292, 3.425, -0.762, 0.045],
      ],
      9,
    );
    g.tube(
      spine,
      0x975936,
      [
        [-0.198, 3.492, -0.189, 0.044],
        [-0.148, 3.597, -0.168, 0.051],
        [0, 3.693, -0.128, 0.061],
        [0.148, 3.597, -0.168, 0.051],
        [0.198, 3.492, -0.189, 0.043],
      ],
      8,
    );
  });
  finish('gold', () => {
    plinth([
      [2.96, 0, 0, dark],
      [2.962, 0.473, 0.537, burnished],
      [3, 0.463, 0.535, gold],
      [3.009, 0, 0, burnished],
    ]);
  });
}

function cloth(g, finish) {
  const ribs = [
    [0, 2.933],
    [0.252, 2.891],
    [0.456, 2.764],
    [0.592, 2.626],
    [0.698, 2.481],
    [0.754, 2.324],
    [0.807, 2.118],
    [0.814, 1.971],
    [0.816, 1.859],
    [0.816, 1.803],
    [0.811, 1.766],
    [0.801, 1.719],
  ];
  const columns = [-1.441, -1.396, -1.344, -1.278, -1.135, -0.86, -0.619, -0.389, -0.193, -0.094, -0.038, 0.016, 0.064];
  finish('cloth', () => {
    for (const s of [-1, 1]) {
      let last;
      columns.forEach((z, j) => {
        const f = (z + 0.644) ** 2,
          binding =
            z < -0.83
              ? [spine, 'Hips', Math.min(0.872, (-z - 0.83) * 1.36)]
              : z > -0.211
                ? [spine, chest, (z + 0.211) * 1.052]
                : spine;
        const row = ribs.map(([x, y], i) => {
          const k = Math.min(j, columns.length - 1 - j, ribs.length - 1 - i);
          const u = i / (ribs.length - 1),
            tint = [slate, burnished, trim, slate][k] ?? team;
          return g.point(
            s * (x * (1 - 0.174 * f) + 0.014 * u * sin(z * 20 + i * 0.55)),
            y + 0.172 * u * f,
            z - 0.067 * u,
            tint,
            binding,
          );
        });
        if (last)
          for (let i = 1; i < row.length; i++) {
            const [a, b] = s > 0 ? [i, i - 1] : [i - 1, i];
            g.face(last[a], last[b], row[b]);
            g.face(last[a], row[b], row[a]);
          }
        last = row;
      });
    }
  });
}
export function platform(gear) {
  const { g, finish, seat } = gear;
  cloth(g, finish);
  dais(g, finish);
  harness(gear);
  panel(g, finish);
  for (const side of [-1, 1]) {
    const left = side > 0,
      ironKey = left ? 'LeftIron' : 'RightIron';
    const q = left ? seat.left : seat.right;
    iron(g, gear, side, q, [
      [side * 0.222, 3.534, -0.246, 0.035, 0.014],
      [side * 0.344, 3.397, -0.173, 0.032, 0.011],
      [side * 0.513, 3.228, -0.084, 0.028, 0.012, [spine, ironKey, 0.45]],
      [q[1], q[2] + 0.135, q[3], 0.026, 0.011, ironKey],
    ]);
  }
}

function harness({ g, finish, rein }) {
  const head = 'Head';
  for (const s of [-1, 1]) {
    finish('leather', () => {
      g.tube(
        head,
        wood,
        [
          [0, 2.839, 1.38, 0.04, 0.018],
          [s * 0.19, 2.826, 1.324, 0.04, 0.019],
          [s * 0.334, 2.805, 1.227, 0.042, 0.02],
          [s * 0.416, 2.803, 1.093, 0.04, 0.018],
          [s * 0.384, 2.841, 0.794, 0.042, 0.019],
          [s * 0.35, 2.833, 0.605, 0.042, 0.018],
          [s * 0.322, 2.828, 0.378, 0.039, 0.016, chest],
          [s * 0.303, 2.864, 0.218, 0.041, 0.017, [chest, spine, 0.42]],
          [s * 0.281, 2.908, 0.015, 0.037, 0.018, spine],
        ],
        7,
      );
      rein(s, dark, 0.017, 12, [0.378, 2.812, 0.839], [0.397, 2.987, 0.476], [0.292, 3.544, 0.218]);
    });
    finish('gold', () => {
      g.blob(head, gold, s * 0.34, 2.831, 1.219, 0.03, 0.041, 0.033, 8, 4);
      g.blob(head, burnished, s * 0.382, 2.822, 0.813, 0.03, 0.039, 0.038, 8, 4);
    });
  }
  finish('gold', () => g.blob(head, gold, 0, 2.831, 1.398, 0.089, 0.098, 0.032, 10, 6));
  // Girth cinched under the blanket.
  finish('leather', () => {
    g.tube(
      spine,
      wood,
      Array.from({ length: 17 }, (_, i) => {
        const t = (i - 8) * 0.197;
        return [(0.749 + 0.091 * cos(t)) * sin(t), 2.077 - 0.801 * cos(t), -0.622, 0.019, 0.066];
      }),
      6,
    );
  });
}

function panel(g, finish) {
  for (const s of [-1, 1]) {
    finish('cloth', () => {
      g.strip(
        5,
        16,
        (i, t, k) => {
          const r = [0.253, 0.221, 0.181, 0.133, 0][i] * (k % 2 ? 0.712 : 1);
          const v = r * sin(t),
            u = r * cos(t);
          const tint = [slate, gold, slate, trim, gold][i];
          return g.point(s * (0.827 - 0.182 * v - 0.133 * u * u + 0.004 * i), 2.134 + v, -0.827 + u, tint, spine);
        },
        s > 0,
        'end',
      );
    });
    finish('gold', () => g.blob(spine, burnished, s * 0.853, 2.134, -0.827, 0.023, 0.049, 0.049, 7, 4));
  }
}
