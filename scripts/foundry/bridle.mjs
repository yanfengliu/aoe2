import { team, slate, trim } from './joinery.mjs';
const { sin, cos } = Math;
const head = 'Head',
  chest = 'Chest',
  leather = 0x43251b,
  brown = 0x693a22,
  gold = 0xc29951,
  iron = 0x9e988d;
export function bridle(g, { finish, rein }, armoured) {
  finish('leather', () => {
    // Two straps wrapped around the actual cross-sections of the head.
    for (const [z, y, w, h] of [
      [1.19, 1.561, 0.093, 0.103],
      [0.905, 1.779, 0.146, 0.164],
    ]) {
      const loop = Array.from({ length: 19 }, (_, i) => {
        const t = (i * Math.PI) / 9,
          u = cos(t),
          v = sin(t);
        return [u * w * (1 - 0.092 * v), y + 0.754 * v * h, z + 0.657 * v * h, 0.012, 0.018];
      });
      g.tube(head, leather, loop, 6);
    }
    for (const side of [-1, 1]) {
      const s = side;
      g.tube(
        head,
        brown,
        [
          [s * 0.113, 1.853, 0.887, 0.016, 0.011],
          [s * 0.136, 1.78, 0.941, 0.021, 0.009],
          [s * 0.149, 1.709, 1.001, 0.018, 0.009],
          [s * 0.128, 1.634, 1.078, 0.016, 0.009],
          [s * 0.094, 1.53, 1.158, 0.016, 0.009],
          [s * 0.092, 1.469, 1.19, 0.013, 0.009],
        ],
        6,
      );
      rein(s, leather, 0.01, 10, [0.111, 1.474, 1.187], [0.193, 1.392, 0.908], [0.24, 1.471, 0.603]);
      g.tube(
        chest,
        brown,
        [
          [0, armoured ? 1.085 : 1.027, 0.764, 0.024, 0.017],
          [s * 0.143, armoured ? 1.092 : 1.038, 0.721, 0.029, 0.015],
          [s * 0.239, armoured ? 1.114 : 1.054, 0.635, 0.03, 0.015],
          [s * 0.291, armoured ? 1.132 : 1.091, 0.493, 0.029, 0.012],
          [s * 0.305, 1.133, 0.393, 0.029, 0.013],
          [s * 0.318, 1.203, 0.198, 0.032, 0.012, 'Spine'],
        ],
        7,
      );
    }
  });
  for (const s of [-1, 1]) {
    finish('metal', () => {
      g.tube(
        head,
        iron,
        Array.from({ length: 12 }, (_, i) => {
          const t = (i * Math.PI * 2) / 11;
          return [s * 0.106, 1.465 + 0.038 * cos(t), 1.188 + 0.038 * sin(t), 0.0065];
        }),
        5,
      );
    });
    finish('gold', () => {
      g.blob(head, gold, s * 0.106, 1.472, 1.191, 0.009, 0.016, 0.016, 7, 4);
      g.blob(head, gold, s * 0.15, 1.754, 0.964, 0.011, 0.025, 0.025, 8, 4);
      g.blob(chest, gold, s * 0.243, armoured ? 1.115 : 1.057, 0.633, 0.018, 0.032, 0.031, 8, 4);
    });
  }
  finish('gold', () => g.blob(chest, gold, 0, armoured ? 1.086 : 1.027, 0.777, 0.052, 0.059, 0.022, 9, 5));
  if (armoured) barding(g, finish);
}

function barding(g, finish) {
  // Overlapping scalloped cloth, a chased rim and gilded scales.
  // Each row wraps continuously around the chest and ends under
  // the saddlecloth, so the chest can flex independently of the girth.
  function skirt(y, z, width, depth, shade, finishName, points, thickness) {
    finish(finishName, () => {
      let prev = [];
      for (let k = 0; k < points.length; k++) {
        const [dy, r] = points[k];
        const row = Array.from({ length: 41 }, (_, i) => {
          const t = (i / 40 - 0.5) * 3.64,
            v = cos(t),
            u = sin(t);
          const d = i % 2 === 0 ? 0 : thickness;
          const c = typeof shade === 'number' ? shade : shade[k];
          return g.point(
            (width + r + d) * u,
            y + dy + 0.154 * (1 - v) - (k === 0 ? d : 0),
            z + (depth + r + d) * v,
            c,
            chest,
          );
        });
        if (k)
          for (let i = 1; i < row.length; i++) {
            g.face(prev[i - 1], prev[i], row[i]);
            g.face(prev[i - 1], row[i], row[i - 1]);
          }
        prev = row;
      }
    });
  }
  skirt(
    0.772,
    0.437,
    0.308,
    0.278,
    [slate, trim, team, team, slate],
    'cloth',
    [
      [0, 0.016],
      [0.029, 0.014],
      [0.067, 0.011],
      [0.158, 0.005],
      [0.262, 0.006],
    ],
    0.011,
  );
  for (let i = 0; i < 2; i++) {
    skirt(
      0.867 + 0.086 * i,
      0.436,
      0.316,
      0.32,
      [0x89622f, gold, 0x876d44, 0x5f5142],
      'gold',
      [
        [0, 0.007],
        [0.023, 0.007],
        [0.082, -0.004],
        [0.112, -0.014],
      ],
      0.013,
    );
  }
  for (const side of [-1, 1]) {
    finish('leather', () => {
      g.tube(
        'Hips',
        leather,
        [
          [side * 0.239, 1.27, -0.329, 0.029, 0.013],
          [side * 0.302, 1.174, -0.448, 0.023, 0.012],
          [side * 0.314, 1.126, -0.555, 0.023, 0.012],
          [side * 0.284, 1.113, -0.644, 0.023, 0.012],
          [side * 0.219, 1.113, -0.728, 0.024, 0.012],
          [side * 0.102, 1.139, -0.81, 0.023, 0.012],
          [0, 1.149, -0.816, 0.018, 0.012],
        ],
        6,
      );
    });
    finish('gold', () => {
      for (const [x, y, z] of [
        [0.315, 1.144, -0.511],
        [0.275, 1.104, -0.667],
        [0.151, 1.128, -0.792],
      ]) {
        g.blob('Hips', gold, side * x, y, z, 0.017, 0.027, 0.018, 6, 4);
      }
    });
  }
  // Arched forehead badge. It sits between the eyes and travels with the poll.
  finish('metal', () => {
    const brow = [
      [1.134, 1.609, 0.092, 0.103, 0.082],
      [1.117, 1.625, 0.091, 0.1, 0.483],
      [1.049, 1.68, 0.119, 0.136, 0.579],
      [1.002, 1.714, 0.134, 0.156, 0.699],
      [0.954, 1.747, 0.143, 0.165, 0.75],
      [0.902, 1.773, 0.133, 0.155, 0.64],
    ];
    let prev = [];
    for (const [z, y, w, h, arc] of brow) {
      const row = Array.from({ length: 11 }, (_, i) => {
        const t = (i / 5 - 1) * arc,
          u = sin(t),
          v = cos(t);
        const r = (h + 0.012 + (i === 5 ? 0.013 : 0)) * v;
        return g.point(
          (w + 0.012) * u * (1 - 0.091 * v),
          y + 0.754 * r,
          z + 0.657 * r,
          i === 0 || i === 10 ? gold : i === 5 ? 0xffca68 : 0x4b6070,
          head,
        );
      });
      if (prev.length)
        for (let i = 1; i < 11; i++) {
          g.face(prev[i - 1], prev[i], row[i]);
          g.face(prev[i - 1], row[i], row[i - 1]);
        }
      prev = row;
    }
  });
  finish('gold', () => {
    g.blob(head, gold, 0, 1.848, 1.119, 0.034, 0.025, 0.026, 9, 5);
    for (const s of [-1, 1]) {
      g.blob(head, gold, s * 0.066, 1.81, 1.101, 0.012, 0.009, 0.009, 6, 4);
      g.blob(head, gold, s * 0.046, 1.776, 1.145, 0.011, 0.009, 0.009, 6, 4);
    }
  });
}
