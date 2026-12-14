import { team, trim, slate } from './joinery.mjs';
import { studioPiece, studioPart } from './regaliaTrim.mjs';
const { cos, sin, abs, PI, max, min } = Math;
const gold = 0xb98b41,
  amber = 0x8d5723,
  sand = 0xc59556,
  dark = 0x493126,
  ivory = 0xf1deb3,
  rust = 0x934633,
  wood = 0x72462c;

// Cut one continuous length of cloth around the chest with a raised selvage.
function folded(g, p) {
  const rows = [
    [-88, -13, dark],
    [-83, 6, sand],
    [-73, 14, ivory],
    [-65, 14, slate],
    [-58, 17, trim],
    [-50, 9, team],
    [-22, 5, team],
    [4, 15, team],
    [13, 4, slate],
    [23, 11, team],
    [45, 17, team],
    [53, 14, trim],
    [61, 17, sand],
    [67, 11, ivory],
    [70, -2, dark],
  ];
  g.strip(rows.length, 38, (i, t) => {
    const [offset, edge, c] = rows[i];
    const shoulder = max(0, sin(t)) ** 3;
    const y = 1168 + 208 * sin(t) + offset * (1 - 0.61 * shoulder) + 4 * cos(3 * t + 0.28 * i);
    const w = 212 - shoulder * (12 + 49 * max(0, 0.56 + offset / 158)) + edge + 4 * cos(t * 5 - 0.37 * i);
    const d = 167 + edge + 6 * sin(6 * t + 0.163 * i);
    return g.point(w * sin(t), y, p.depth(y) + d * cos(t), c, p.spine(y), 0.948 + 0.088 * cos(4 * t + 0.36 * i));
  });
}

// Two woven strips fold independently over the mounted vestment.
function stole(g, p, sign) {
  const seams = [
    [764, 94, 153],
    [802, 94, 158],
    [840, 84, 161],
    [894, 85, 163],
    [942, 85, 164],
    [1049, 96, 159],
    [1155, 91, 159],
    [1245, 91, 171],
    [1314, 113, 149],
    [1368, 125, 126],
    [1413, 104, 67],
    [1421, 117, -33],
    [1401, 119, -102],
    [1319, 114, -146],
    [1172, 114, -151],
    [1032, 103, -148],
    [915, 88, -151],
  ];
  g.strip(
    seams.length,
    20,
    (i, t, j) => {
      const [y, w, d] = seams[i];
      const k = j < 10 ? j : 19 - j;
      const u = k / 4.5 - 1,
        l = j < 10 ? 1 : -1;
      const c = k === 0 || k === 9 ? sand : k === 1 || k === 8 ? trim : i === 1 ? ivory : i === 2 ? gold : team;
      const angle = i < 9 ? 0 : i > 12 ? PI : (PI * (i - 9)) / 3;
      const rise = 7 * l + 5 * cos(u * 4 + i * 0.38) - 13 * u * sign;
      return g.point(w * sign + u * 47, y + rise * sin(angle), p.depth(y) + d + rise * cos(angle), c, p.spine(y));
    },
    true,
  );
}
export function sash(g, p, finish) {
  if (p.riding) for (const s of [-1, 1]) stole(g, p, s);
  else folded(g, p);
  finish('cloth');
}

export function fastenings(g, p, finish) {
  const c = p.riding ? 0x977243 : 0x815335;
  const y = p.waist;
  for (let j = 0; j < 3; j++) {
    const rows = Array.from({ length: 27 }, (_, i) => {
      const t = (i / 26) * PI * 2;
      return [198 * sin(t), y + j * 13 + 6 * sin(3 * t + 0.8 * j) - 11 * cos(t), p.depth(y) + 153 * cos(t), 9];
    });
    g.tube('Hips', j === 1 ? c : sand, rows, 6);
  }
  const x = p.riding ? -97 : 107,
    z = p.riding ? 169 : 139;
  g.tube(
    'Hips',
    c,
    [
      [x, y + 21, z - 29, 9],
      [x + 18, y, z, 13],
      [x + 21, y - 64, z + 6, 9],
      [x + 5, y - 122, z + 18, 10],
      [x, y - 192, z + 27, 8],
      [x, y - 224, z + 32, 16],
      [x, y - 237, z + 32, 12],
    ],
    7,
  );
  finish('cloth');
  const ring = studioPart('runic-lantern-staff', 'CharmRing');
  studioPiece(g, ring, 'Hips', (_, h) => (q) => [
    x + 9 + q.x * 288,
    y + 18 + q.y * 339,
    z + 7 + q.z * 195,
    h === 0x9aaba9 ? gold : rust,
  ]);
  finish('gold');
  if (p.riding) {
    const brooch = studioPart('royal-heraldic-cape', 'CapeClasp');
    studioPiece(g, brooch, 'Spine2', (_, h) => (q) => [
      q.x * 343,
      1332 + q.y * 281,
      147 + q.z * 274,
      h === 0x3e878e ? rust : gold,
    ]);
    finish('gold');
  }
}

function pilgrimStaff(g, p, finish) {
  const joint = 'PilgrimRod',
    o = p.pose(joint);
  const sections = [
    [-926, 0, 11],
    [-912, 0, 14],
    [-866, -1, 14],
    [-579, 1, 13],
    [-383, 4, 14],
    [-281, 6, 13],
    [-111, 3, 14],
    [73, -2, 13],
    [203, 2, 15],
    [388, 4, 16],
    [479, 1, 18],
    [525, 1, 15],
    [548, 1, 18],
  ];
  const make = (list) => list.map(([h, k, r]) => [o.x + k, o.y + h, o.z + 0.014 * h, r]);
  g.tube(joint, wood, make(sections), 10);
  finish('wood');
  g.tube(
    joint,
    dark,
    make([
      [-89, 3, 14],
      [-81, 3, 17],
      [77, -1, 16],
      [92, -1, 14],
    ]),
    10,
  );
  finish('leather');
  g.tube(
    joint,
    gold,
    make([
      [-930, 0, 1],
      [-927, 0, 15],
      [-878, -1, 15],
      [-867, -1, 13],
    ]),
    10,
  );
  g.tube(
    joint,
    gold,
    make([
      [469, 1, 16],
      [478, 1, 19],
      [494, 1, 20],
      [503, 1, 15],
    ]),
    10,
  );
  const wheel = studioPart('temple-monk', 'PrayerWheel');
  studioPiece(g, wheel, joint, (_, h) => (q) => [
    o.x + q.x * 427,
    o.y + 585 + q.y * 453,
    o.z + 9 + q.z * 427,
    h === 0x2d3336 ? dark : h === 0xc96a2b ? amber : h === 0xe0b84c ? gold : ivory,
  ]);
  finish('gold');
  // Beads wind loosely round the free wrist.
  const hand = p.pose('LeftHand');
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    g.blob(
      'LeftHand',
      i % 4 ? rust : sand,
      hand.x - 14 + 4 * sin(a * 2),
      hand.y + 39 * cos(a),
      hand.z + 45 * sin(a),
      10,
      11,
      11,
      6,
      4,
    );
  }
  finish('wood');
}
export function keepsakes(g, p, finish) {
  if (!p.riding) return pilgrimStaff(g, p, finish);
  const joint = 'Censer',
    o = p.pose(joint);
  const relic = studioPart('plague-apothecary', 'ApothecaryCenser');
  studioPiece(g, relic, joint, (_, h) => (q) => [
    o.x + q.x * 785,
    o.y + q.y * 826,
    o.z + q.z * 785,
    h === 0x9aaba9 ? dark : h === 0xba8c3e ? gold : rust,
  ]);
  finish('gold');
}
