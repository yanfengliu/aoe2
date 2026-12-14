import { team, trim, slate } from './joinery.mjs';
import { iron } from './saddlery.mjs';
const gold = 0xe3af57,
  chest = 'Chest',
  spine = 'Spine',
  leather = 0x6e3923;
const { sin, cos } = Math;
export function camelSeat(gear) {
  const { g, seat, finish } = gear;
  rug(g, finish);
  halter(gear);
  fringe(g, finish);
  embroidery(g, finish);
  finish('leather', () => {
    g.blob(spine, leather, 0, 1.953, -0.283, 0.295, 0.097, 0.283, 17, 7);
    for (const [z, y] of [
      [-0.094, 2.103],
      [-0.496, 2.201],
    ]) {
      g.tube(
        spine,
        0x855536,
        [
          [-0.257, 1.849, z, 0.034],
          [-0.196, 1.982, z, 0.056],
          [-0.118, y - 0.045, z, 0.041],
          [0, y, z, 0.053],
          [0.118, y - 0.045, z, 0.041],
          [0.196, 1.982, z, 0.056],
          [0.257, 1.849, z, 0.034],
        ],
        9,
      );
    }
  });
  for (const side of [-1, 1]) {
    const left = side > 0,
      ironKey = left ? 'LeftIron' : 'RightIron';
    const q = left ? seat.left : seat.right;
    iron(g, gear, side, q, [
      [side * 0.199, 1.973, -0.247, 0.022, 0.012],
      [side * 0.405, 1.821, -0.143, 0.029, 0.012],
      [side * 0.484, 1.691, -0.067, 0.022, 0.012, [spine, ironKey, 0.38]],
      [q[1], q[2] + 0.143, q[3], 0.02, 0.012, ironKey],
    ]);
  }
}

// The rear of the rug curves up over the hump. Its front narrows
// under the seat. Alternating rows give the edge a woven piping.
function rug(g, finish) {
  finish('cloth', () => {
    const ends = [
      [-1.105, slate],
      [-1.077, gold],
      [-1.041, slate],
      [-1.008, trim],
      [-0.96, team],
      [-0.868, team],
      [-0.761, team],
      [-0.663, team],
      [-0.526, team],
      [-0.405, team],
      [-0.26, team],
      [-0.158, team],
      [-0.059, trim],
      [-0.012, slate],
      [0.028, gold],
      [0.048, slate],
    ];
    const ribs = [
      [0, 1.937],
      [0.141, 1.91],
      [0.265, 1.821],
      [0.346, 1.731],
      [0.399, 1.621],
      [0.421, 1.491],
      [0.422, 1.409],
      [0.421, 1.371],
      [0.423, 1.313],
      [0.424, 1.276],
      [0.423, 1.24],
      [0.42, 1.221],
    ];
    for (const side of [-1, 1]) {
      let last;
      ends.forEach(([z, c], j) => {
        const hump = 0.357 * Math.exp(-(((z + 0.733) * 4.124) ** 2));
        const row = ribs.map(([w, h], i) => {
          const v = i / (ribs.length - 1);
          const k = Math.min(j, ends.length - 1 - j, ribs.length - 1 - i);
          const sway = 0.013 * sin(26 * z + 0.653 * i) * v;
          const y = h + hump * Math.max(0.01, 1 - (i / 5) ** 1.594) + 0.037 * z * z;
          const joint = z < -0.767 ? [spine, 'Hips', Math.min(0.879, (-z - 0.767) * 2.615)] : spine;
          return g.point(
            side * (w + sway),
            y,
            z - v * 0.03,
            k === 0 ? slate : k === 1 ? gold : k === 2 ? slate : k === 3 ? trim : c,
            joint,
          );
        });
        if (last)
          for (let i = 1; i < row.length; i++) {
            const [a, b] = side > 0 ? [i, i - 1] : [i - 1, i];
            g.face(last[a], last[b], row[b]);
            g.face(last[a], row[b], row[a]);
          }
        last = row;
      });
    }
  });
}

function halter({ g, finish, rein }) {
  const head = 'Head',
    rope = 0x67442c;
  finish('leather', () => {
    for (const [z, y, w, h] of [
      [1.304, 2.069, 0.124, 0.139],
      [0.966, 2.168, 0.153, 0.166],
    ]) {
      g.tube(
        head,
        rope,
        Array.from({ length: 17 }, (_, i) => {
          const t = (i * Math.PI) / 8,
            v = sin(t);
          return [cos(t) * w * (1 - 0.081 * v), y + v * h, z + 0.24 * v * h, 0.01, 0.014];
        }),
        6,
      );
    }
  });
  for (const s of [-1, 1]) {
    finish('leather', () => {
      g.tube(
        head,
        leather,
        [
          [s * 0.137, 2.216, 0.948, 0.019, 0.009],
          [s * 0.17, 2.131, 1.014, 0.015, 0.009],
          [s * 0.16, 2.117, 1.098, 0.014, 0.01],
          [s * 0.121, 2.06, 1.239, 0.012, 0.009],
          [s * 0.115, 2.012, 1.296, 0.01, 0.008],
        ],
        7,
      );
      rein(s, rope, 0.009, 20, [0.124, 2.014, 1.288], [0.197, 1.821, 0.91], [0.322, 1.722, 0.425]);
    });
    finish('gold', () => {
      g.tube(
        head,
        gold,
        Array.from({ length: 12 }, (_, i) => {
          const t = (i * 2 * Math.PI) / 11;
          return [s * 0.118, 2.012 + 0.031 * cos(t), 1.283 + 0.031 * sin(t), 0.005];
        }),
        5,
      );
      g.blob(head, gold, s * 0.168, 2.13, 1.044, 0.01, 0.021, 0.021, 7, 4);
    });
  }
}

function fringe(g, finish) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = -1.094 + i * 0.149,
        u = side * (0.423 + 0.014 * sin(26 * z + 7.12)),
        y = 1.225 + 0.032 * z * z;
      const bone = z < -0.795 ? [spine, 'Hips', Math.min(0.879, (-z - 0.797) * 2.615)] : spine;
      finish('cloth', () => {
        g.tube(
          bone,
          i % 2 ? trim : slate,
          [
            [u - side * 0.009, y + 0.039, z, 0.01],
            [u, y - 0.023, z, 0.008],
            [u, y - 0.037, z, 0.018],
            [u, y - 0.092, z + 0.003, 0.029],
            [u, y - 0.095, z, 0.008],
          ],
          6,
        );
      });
    }
  }
}

function embroidery(g, finish) {
  for (const side of [-1, 1]) {
    finish('cloth', () => {
      for (let i = -1; i <= 1; i++) {
        const z = -0.674 + i * 0.175,
          y = 1.532 + 0.037 * z * z;
        const joint = z < -0.767 ? [spine, 'Hips', (-z - 0.767) * 2.615] : spine;
        const radius = i === 0 ? 0.115 : 0.071;
        const colors = i === 0 ? [slate, gold, slate, trim] : [slate, trim, slate, gold];
        g.strip(
          4,
          4,
          (j, t) => {
            const r = [radius, radius * 0.855, radius * 0.531, 0.001][j];
            const v = cos(t),
              h = sin(t);
            const x = 0.438 + 0.0025 * j - 0.128 * h * r;
            return g.point(x * side, y + h * r, z + v * r * 0.78, colors[j], joint);
          },
          side > 0,
          'end',
        );
      }
    });
  }
  finish('leather', () => {
    g.tube(
      spine,
      leather,
      Array.from({ length: 21 }, (_, i) => {
        const t = (i - 10) * 0.19;
        return [0.39 * sin(t), 1.466 - 0.431 * cos(t), -0.306, 0.018, 0.024];
      }),
      6,
    );
  });
}
