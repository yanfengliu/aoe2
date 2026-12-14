import { studioPart, studioPiece } from './regaliaTrim.mjs';
import { team, slate, trim } from './joinery.mjs';

const { sin, cos, max, abs, PI } = Math;
const iron = 0x394248,
  steel = 0x808d96,
  pewter = 0xb1b9ba,
  shadow = 0x25262a;
const brass = 0xb98b48,
  bronze = 0x97683b,
  oak = 0x674126,
  hide = 0x865135;
const umber = 0x452620,
  linen = 0xd5bb87,
  flax = 0xe8d5ac,
  maroon = 0x763c30;

export function dome(g, p, finish) {
  const h = p.pose('Head'),
    knight = p.mail;
  const crown = knight ? steel : 0x646d70;
  // The brim rises in front and falls to the nape at the back.
  const rings = [
    [63, 88, shadow],
    [88, 115, iron],
    [89, 124, bronze],
    [96, 126, brass],
    [106, 126, iron],
    [119, 124, iron],
    [128, 123, knight ? pewter : brass],
    [141, 118, crown],
    [163, 109, crown],
    [188, 93, crown],
    [211, 65, crown],
    [229, 41, crown],
    [235, 26, iron],
    [241, 14, brass],
    [242, 0, brass],
  ];
  g.strip(
    rings.length,
    28,
    (i, t) => {
      const [y, r, c] = rings[i];
      const high = i > 5 && i < 12;
      const facet = high ? cos(t * 7) * 0.047 : 0;
      const w = r * (1 + facet);
      const lip = max(0, 128 - y) * cos(t) * 0.68;
      return g.point(
        h.x + w * sin(t),
        h.y + y + lip,
        h.z - 14 + 1.071 * w * cos(t) - (high ? (y - 129) * 0.104 : 0),
        c,
        'Head',
        0.968 + 1.096 * facet,
      );
    },
    false,
    'end',
  );
  finish('metal');
  const nordic = studioPart('viking-shieldmaiden', 'NordicHelm');
  studioPiece(g, nordic, 'Head', (m, c) => {
    if (c === 0xc99848 && abs(m.position.x) > 0.224)
      return (q) => [h.x + q.x * 473, h.y + 53 + q.y * 442, h.z + q.z * 412, brass];
    if (c === 0x9aaba9 && m.position.z > 0.26)
      return (q) => [h.x + q.x * 447, h.y + 112 + q.y * 433, h.z + q.z * 436, knight ? pewter : brass];
  });
  finish('metal');
  for (let k = 0; k < 12; k++) {
    const t = (k * PI) / 6;
    g.blob('Head', brass, h.x + 125 * sin(t), h.y + 111 + 14 * cos(t), h.z - 14 + 133 * cos(t), 5, 6, 6, 6, 3);
  }
  finish('gold');
  const rows = [
    [128, 107],
    [78, 123],
    [31, 125],
    [-43, 123],
    [-73, 128],
    [-85, 140],
    [-129, 151],
    [-153, 164],
    [-168, 156],
  ];
  // Veil the temples, leave the face open between the cheek edges.
  let last;
  for (let i = 0; i < rows.length; i++) {
    const [a, w] = rows[i],
      gap = 0.843 + (0.151 * max(0, -a)) / 163;
    const line = [];
    for (let j = 0; j <= 24; j++) {
      const t = gap + ((2 * PI - 2 * gap) * j) / 24;
      const v = cos(t);
      const u = sin(t);
      const c = i === 7 ? brass : knight ? (j % 2 ? iron : steel) : i < 5 ? team : slate;
      const fold = 5 * cos(11 * t + 0.42 * i);
      line.push(
        g.point(
          h.x + (w + fold) * u,
          h.y + a + 21 * max(0, v),
          h.z - 8 + (w + 13 + fold) * v,
          c,
          'Head',
          0.953 + 0.067 * sin(j * 1.56 + i),
        ),
      );
      if (i && j) {
        g.face(last[j - 1], line[j - 1], line[j]);
        g.face(last[j - 1], line[j], last[j]);
      }
    }
    last = line;
  }
  finish(knight ? 'metal' : 'cloth');
}

export function brigandine(g, p, finish) {
  const leather = p.foot,
    desert = p.desert;
  const dye = desert ? linen : team;
  const rows = [
    [-0.213, 184, 126, slate],
    [-0.037, 173, 121, dye],
    [0.064, 187, 136, dye],
    [0.241, 196, 136, dye],
    [0.468, 189, 141, dye],
    [0.701, 201, 144, dye],
    [0.871, 212, 149, dye],
    [1.022, 209, 139, dye],
    [1.082, 170, 121, dye],
    [1.124, 105, 93, slate],
  ];
  const length = p.shoulder - p.waist;
  g.strip(rows.length, 22, (i, t) => {
    const [v, w, d, c] = rows[i];
    const y = p.waist + v * length,
      fold = sin(8 * t - 0.362 * i) + 0.36 * cos(5 * t - 0.12 * i);
    return g.point(
      (w + 6 * fold) * sin(t),
      y + 4 * fold,
      p.depth(y) + (d + 6 * fold) * cos(t),
      c,
      p.spine(y),
      0.985 + 0.065 * fold,
    );
  });
  finish('cloth');
  const base = desert ? oak : leather ? hide : steel;
  const edge = desert ? linen : leather ? bronze : pewter;
  const shade = leather || desert ? umber : iron;
  // Turned edges around each armhole. Below the arms the front
  // and back panels close around the ribs and meet the belt.
  const cap = [
    [0, 183, 139, shade],
    [0.049, 201, 151, base],
    [0.089, 208, 154, edge],
    [0.146, 204, 152, base],
    [0.288, 208, 157, base],
    [0.442, 215, 164, base],
    [0.635, 225, 168, base],
    [0.766, 236, 177, base],
    [0.862, 222, 165, base],
    [0.941, 196, 148, edge],
    [1.063, 167, 131, base],
    [1.112, 121, 94, shade],
  ];
  g.strip(cap.length, 26, (i, t) => {
    const [r, w, d, c] = cap[i];
    const fold = max(0, r - 0.55) ** 2,
      opening = fold * (172 * max(0, cos(t)) ** 4 + 70);
    const y = p.waist + r * length - opening;
    const facet = abs(sin(5 * t)) ** 5;
    const narrow = fold * abs(sin(t)) ** 4 * 192;
    return g.point(
      (w + 3 * facet - narrow) * sin(t),
      y,
      p.depth(y) + (d + 6 * facet - (desert || leather ? Math.max(0, r - 0.451) * 74 : 0)) * cos(t),
      c,
      p.spine(y),
      0.965 + 0.079 * facet,
    );
  });
  finish(leather || desert ? 'leather' : 'metal');
  for (const a of [-0.894, -0.354, 0.354, 0.894]) {
    for (let i = 0; i < 4; i++) {
      const y = p.waist + 92 + i * 86,
        w = 199 + i * 12;
      g.blob(p.spine(y), brass, w * sin(a), y, p.depth(y) + (152 + 6 * i) * cos(a), 6, 6, 6, 5, 4);
    }
  }
  finish('gold');
}

// The scarf sits on the shoulders. The tied band or wrapped crown
// follows the head as a separate, shared costume piece.
export function travelWrap(g, p, finish) {
  const desert = p.desert;
  const pale = desert ? flax : trim;
  const cloth = desert ? linen : team;
  const rows = [
    [-171, 209, 162, shadow],
    [-142, 239, 181, cloth],
    [-119, 223, 181, pale],
    [-92, 215, 185, cloth],
    [-87, 213, 174, desert ? bronze : slate],
    [-65, 218, 174, cloth],
    [-48, 218, 162, pale],
    [-31, 207, 159, cloth],
    [-23, 196, 148, desert ? bronze : slate],
    [-16, 199, 155, cloth],
    [0, 201, 149, pale],
    [23, 162, 134, cloth],
    [37, 144, 121, bronze],
    [47, 145, 123, cloth],
    [63, 112, 105, pale],
    [67, 87, 85, umber],
  ];
  g.strip(rows.length, 28, (i, t) => {
    const [a, w, d, c] = rows[i],
      r = p.desert ? 1 : 0.865;
    const wave = 8 * sin(5 * t + i * 0.239);
    const sag = max(0, cos(t + 0.463 - i * 0.041)) ** 4 * (1 - i / 16) * 54;
    const y = p.shoulder + a * r + sin(t) * 10 - sag + wave * 0.245 + 11;
    const extra = 23 * max(0, 1 - i / 10);
    return g.point(
      (w + wave + extra * 0.461) * sin(t),
      y,
      p.depth(y) + (d + 0.514 * wave + extra) * cos(t),
      c,
      'Spine2',
      0.985 + 0.009 * wave,
    );
  });
  finish('cloth');
  if (!desert) {
    const h = p.pose('Head');
    const rows = [
      [-25, 112, 124, slate],
      [-23, 121, 129, team],
      [-12, 123, 132, team],
      [2, 122, 132, trim],
      [7, 124, 131, team],
      [18, 118, 128, team],
      [25, 116, 124, slate],
      [23, 102, 114, slate],
    ];
    g.strip(rows.length, 28, (i, t) => {
      const [v, r, d, c] = rows[i];
      return g.point(
        h.x + 0.926 * r * sin(t),
        h.y + 99 + 0.871 * v + 29 * cos(t) - 4 * sin(3 * t + 0.55 * i),
        h.z - 8 + 0.914 * d * cos(t),
        c,
        'Head',
      );
    });
    g.blob('Head', team, h.x + 42, h.y + 70, h.z - 112, 34, 31, 24, 9, 6);
    for (const s of [-1, 1]) {
      const rows = [
        [42, 69, -117],
        [51, 43, -131],
        [79, 21, -138],
        [119, 3, -149],
        [132, -24, -152],
        [142, -57, -141],
        [149, -89, -127],
      ];
      g.strip(rows.length, 7, (i, t) => {
        const [x, y, z] = rows[i];
        return g.point(
          h.x + x + 9 * s + cos(t) * 14,
          h.y + y + 5 * sin(t) + s * i * 3,
          h.z + z + 16 * sin(t) + s * 9,
          s > 0 ? slate : team,
          'Head',
        );
      });
    }
    finish('cloth');
    return;
  }
  const bottle = studioPart('desert-nomad', 'WaterFlask');
  studioPiece(g, bottle, 'Hips', (_, c) => (q) => [
    221 + q.x * 531,
    p.waist - 92 + q.y * 634,
    p.depth(p.waist) - 54 + q.z * 502,
    c === 0x2f6d7a ? team : c,
  ]);
  finish('leather');
  g.tube(
    'Hips',
    oak,
    [
      [194, p.waist + 7, -21, 8],
      [221, p.waist - 31, -37, 10],
      [221, p.waist - 58, -29, 7],
    ],
    6,
  );
  finish('leather');
}

export function straps(g, p, finish) {
  // A narrow shoulder strap continues diagonally behind the back.
  const s = p.desert ? -1 : 1;
  const a = p.waist,
    span = p.shoulder - a;
  const rows = [
    [0.032, 95, 127, -5],
    [0.199, 69, 155, 5],
    [0.369, 34, 166, 4],
    [0.54, 3, 175, 3],
    [0.628, -22, 181, 9],
    [0.731, -47, 190, 17],
    [0.907, -91, 173, 11],
    [1.002, -122, 153, -7],
    [1.066, -137, 105, -23],
    [1.097, -142, 42, -13],
    [1.093, -139, -22],
    [1.064, -127, -77],
    [1.011, -117, -139],
    [0.923, -98, -158],
    [0.723, -49, -177],
    [0.504, 4, -173],
    [0.234, 59, -154],
    [0.157, 86, -143],
    [0.034, 103, -117],
  ];
  const w = p.mail ? 15 : p.foot ? 20 : 18;
  g.strip(
    rows.length,
    8,
    (i, t, k) => {
      const [u, x, z, leatherOffset = 1] = rows[i],
        y = a + span * u;
      const extra = p.mail ? -8 : p.foot || p.desert ? leatherOffset : 0;
      const bend = sin(t) * w;
      return g.point(
        s * (x + bend),
        y + cos(t) * 6 * max(0, 1 - abs(z) / 132),
        p.depth(y) + z + (z < 0 ? -1 : 1) * (extra + cos(t) * 5.6) - 0.0038 * bend * x,
        k === 2 || k === 6 ? bronze : oak,
        p.spine(y),
      );
    },
    s < 0,
  );
  finish('leather');
  const pin = studioPart('forest-ranger', 'LeafClasp');
  studioPiece(g, pin, 'Spine2', (_, c) => (q) => [
    -s * 72 + q.x * 324,
    p.shoulder - 89 + q.y * 344,
    p.depth(p.shoulder - 86) + (p.foot || p.desert ? 194 : p.mail ? 154 : 180) + q.z * 383,
    c === 0x3e878e ? 0x316554 : brass,
  ]);
  finish('gold');
}
