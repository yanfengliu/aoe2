import { team, trim, slate } from './joinery.mjs';
import { recipe } from './studio.mjs';
import { studioPiece } from './regaliaTrim.mjs';
const { sin, cos } = Math;

function pins(g, p, finish) {
  if (p.mail) {
    const clasp = recipe('royal-heraldic-cape').getObjectByName('CapeClasp');
    studioPiece(g, clasp, 'Spine2', (_, shade) => (q) => {
      const x = 392 * q.x,
        y = 1351 + 383 * (q.y - 1.34);
      return [x, y, p.depth(y) + 177 - 0.0013 * x * x + 259 * (q.z - 0.25), shade === 0x3e878e ? 0x215956 : 0xe3aa53];
    });
  } else {
    const model = recipe('viking-shieldmaiden').getObjectByName('Chest');
    studioPiece(g, model, 'Spine2', (m, c) => {
      if (m.parent !== model || c !== 0xc99848) return;
      return (q) => {
        const x = q.x * 536,
          y = 1359 + (q.y - 1.466) * 574;
        return [x, y, p.depth(y) + 171 + (q.z - 0.264) * 458, 0xf1bc60];
      };
    });
  }
  finish('gold');
}

export function trimCoat(g, p, finish) {
  if (!p.mail && !p.sash) {
    const rows = [
      [872, 133],
      [921, 131],
      [973, 129],
      [1022, 134],
      [1083, 133],
      [1191, 144],
      [1264, 150],
      [1311, 149],
      [1354, 143],
      [1387, 126],
      [1408, 104],
    ];
    for (const side of [-1, 1])
      g.tube(
        'Hips',
        0x4c291c,
        rows.map(([y, z]) => [side * 8, y, p.depth(y) + p.scale * z, 7, 4, p.spine(y)]),
        6,
      );
    for (let k = 0; k < (p.fur ? 5 : 4); k++) {
      const y = 970 + k * 68,
        z = p.depth(y) + (k < 3 ? 138 : 151) * p.scale;
      g.tube(
        p.spine(y),
        0xbb8b58,
        [
          [-20, y, z - 8, 4],
          [-16, y - 2, z + 5, 4],
          [13, y + 7, z + 5, 4],
          [19, y + 8, z - 9, 4],
        ],
        5,
      );
    }
    finish('leather');
  }
  if (!p.mail && !p.fur) {
    const sign = p.sash ? -1 : 1;
    g.blob('Spine2', 0xd19c4f, sign * 88, 1334, 119, 32, 35, 13, 10, 4);
    g.blob('Spine2', p.sash ? 0x215d59 : 0x70472a, sign * 88, 1334, 128, 22, 24, 9, 9, 4);
    finish('gold');
    return;
  }
  // The fold falls on the chest while the shoulders carry the high seams.
  const rows = [
    [1320, 166, 131],
    [1326, 244, 175],
    [1334, 253, 181],
    [1357, 255, 172],
    [1372, 239, 161],
    [1377, 235, 154],
    [1382, 218, 148],
    [1425, 154, 107],
    [1452, 81, 84],
    [1440, 59, 58],
  ];
  const colors = p.fur
    ? [0x433023, 0x61432b, 0x8b6d52, 0x94765d, 0x755235, 0xb69b76, 0xc3a983, 0xa38768, 0x725843, 0x6e4f2b]
    : [slate, slate, trim, team, team, slate, team, team, slate, slate];
  g.strip(rows.length, 36, (j, t) => {
    const [y, w, d] = rows[j],
      a = sin(t),
      v = cos(t);
    const rag = p.fur ? sin(16 * t + 0.12 * j) : 0;
    const dy = y - (1 - j / 10) * 23 * v + rag * (12 - j) + (1 - j / 10) * (62 * a * a + 22);
    return g.point((w + rag * 7) * a, dy, p.depth(y) + d * v, colors[j], 'Spine2', 1 + rag * 0.204);
  });
  if (p.fur)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = sin(a),
        z = cos(a);
      const height = 1394 + 53 * x * x - 27 * z;
      const curl = (r, h, w) => [x * r, height + h, 0.714 * z * r - 24, w];
      const len = 75 + 25 * sin(17 * a);
      g.tube(
        'Spine2',
        k % 2 ? 0x977759 : 0x6c4b32,
        [curl(197, 37, 13), curl(232, 5, 29), curl(245, -21, 26), curl(253, -len, 1)],
        5,
      );
    }
  finish(p.fur ? 'fur' : 'cloth');
  pins(g, p, finish);
}
