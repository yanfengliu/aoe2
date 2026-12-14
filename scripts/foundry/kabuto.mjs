import { studioPart, studioPiece } from './regaliaTrim.mjs';
import { team, trim } from './joinery.mjs';
const { cos, sin, PI, max, abs } = Math;
const head = 'Head',
  iron = 0x24272b,
  lacquer = 0x482321,
  dark = 0x251f21,
  red = 0x81352b,
  brass = 0xd3a356;

// A half-ring of overlapping lames wraps the neck. Roll the two
// forward ends out into wings, leaving the cheeks and eyes exposed.
function nape(g, h) {
  const steps = 20;
  for (let row = 0; row < 4; row++) {
    const sec = [
      [0, -6, dark],
      [0, 3, red],
      [5, 5, lacquer],
      [22, 13, lacquer],
      [26, 14, brass],
      [29, 11, red],
      [27, -2, dark],
    ];
    let prev;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const t = PI + 4.19 * (u - 0.5);
      const flare = max(0, (abs(u - 0.5) - 0.385) * 8.7) ** 2;
      const edge = (row === 0 ? 1 : row === 1 ? 0.65 : 0.23) * flare;
      const strip = sec.map(([dy, d, c]) => {
        const y = 125 - row * 27 - dy - 37 * (1 - cos(t) * cos(t)) * 0.25 + edge * 19;
        const r = 112 + row * 9 + d + 35 * edge;
        return g.point(
          h.x + r * sin(t),
          h.y + y - 24 * max(0, -cos(t)),
          h.z - 26 + (r + 12) * cos(t) + edge * 14,
          c,
          head,
          0.918 + 0.08 * cos(t * 9),
        );
      });
      if (prev)
        for (let i = 1; i < strip.length; i++) {
          g.face(prev[i - 1], prev[i], strip[i]);
          g.face(prev[i - 1], strip[i], strip[i - 1]);
        }
      prev = strip;
    }
  }
}

export function kabuto(g, p, finish) {
  const h = p.pose(head);
  const bowl = [
    [66, 82, dark],
    [96, 114, iron],
    [104, 127, red],
    [115, 129, lacquer],
    [122, 125, brass],
    [129, 119, iron],
    [142, 118, iron],
    [167, 108, iron],
    [197, 84, iron],
    [217, 55, iron],
    [223, 31, brass],
    [231, 19, brass],
    [230, 0, dark],
  ];
  g.strip(
    bowl.length,
    32,
    (i, t) => {
      const [y, r, c] = bowl[i],
        ridge = i > 4 && i < 11 ? cos(16 * t) : 0;
      const peak = max(0, cos(t)) ** 6;
      const lip = peak * max(0, 1 - abs(y - 115) / 19);
      return g.point(
        h.x + sin(t) * (r + ridge * 2),
        h.y + y - 7 * lip + max(0, 118 - y) * cos(t) * 0.28,
        h.z - 11 + cos(t) * (1.065 * r + ridge * 3) + 48 * lip,
        c,
        head,
        0.982 + 0.175 * ridge,
      );
    },
    false,
    'end',
  );
  finish('metal');
  nape(g, h);
  finish('leather');
  const horns = studioPart('horned-samurai-kabuto', 'KabutoCrest');
  studioPiece(g, horns, head, () => (q) => [
    h.x + q.x * 434,
    h.y + 132 + q.y * 339,
    h.z + 137 + q.z * 410 - 68 * abs(q.x),
    brass,
  ]);
  const badge = studioPart('horned-samurai-kabuto', 'CrestBadge');
  studioPiece(g, badge, head, (_, c) => (q) => [
    h.x + q.x * 476,
    h.y + 150 + q.y * 451,
    h.z + 139 + q.z * 320,
    c === 0x3e878e ? 0x237266 : brass,
  ]);
  finish('gold');
  // The chin braid runs behind the beard to the ear flaps.
  for (const s of [-1, 1]) {
    const path = [
      [114, 85, 46],
      [109, 8, 58],
      [89, -60, 41],
      [60, -82, 53],
      [20, -90, 57],
      [0, -91, 54],
    ];
    g.tube(
      head,
      trim,
      path.map(([x, y, z]) => [h.x + s * x, h.y + y, h.z + z, 7]),
      6,
    );
  }
  for (let i = -3; i <= 3; i++) {
    const t = PI + 0.559 * i;
    g.tube(
      head,
      team,
      [
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 1],
        [4, 0],
      ].map(([j, up]) => {
        const r = 125 + 9 * j + up * 5;
        return [h.x + sin(t) * r, h.y + 117 - 25 * j - 24 * max(-cos(t), 0), h.z - 26 + cos(t) * (r + 12), 4.2];
      }),
      5,
    );
  }
  finish('cloth');
}
