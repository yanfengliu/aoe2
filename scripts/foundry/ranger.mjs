import { tailored } from './cut.mjs';
import { armPattern, pants } from './regaliaLimbs.mjs';
import { belt } from './regaliaTrim.mjs';
import { mantle } from './cloak.mjs';
import { cap, caseBelt, details } from './rangerTrim.mjs';
import { team, slate, trim } from './joinery.mjs';

const { sin, cos, max, abs } = Math;
const green = 0x315038,
  linen = 0xc3a079,
  shadow = 0x452f25,
  hide = 0x805237,
  hem = 0xac8054;

function sleeves(g, p, side, finish) {
  const { sleeve } = armPattern(g, p, side);
  const c = p.long ? 0x8b7e5e : 0xc8a277;
  sleeve([
    [0.214, 0, 0, c],
    [0.382, 65, 62, c],
    [0.46, 66, 68, c],
    [0.532, 61, 63, c],
    [0.738, 56, 60, c],
    [0.902, 50, 56, c],
    [0.984, 53, 54, c],
    [1.09, 58, 61, c],
    [1.258, 56, 57, c],
    [1.5, 44, 52, c],
    [1.887, 37, 36, c],
  ]);
  sleeve([
    [-0.393, 0, 0, slate],
    [-0.32, 58, 55, slate],
    [-0.22, 80, 86, team],
    [-0.075, 88, 91, team],
    [0.02, 89, 94, team],
    [0.081, 85, 91, slate, 7],
    [0.094, 87, 93, team, 7],
    [0.226, 80, 84, team],
    [0.39, 77, 78, team, 6],
    [0.412, 78, 79, trim, 7],
    [0.445, 78, 79, linen, 7],
    [0.488, 76, 79, slate, 8],
    [0.519, 77, 79, team, 8],
    [0.541, 59, 61, slate, 9],
  ]);
  finish('cloth');
  sleeve([
    [1.21, 55, 56, shadow],
    [1.231, 65, 66, hide],
    [1.254, 65, 67, hem],
    [1.27, 62, 63, shadow],
    [1.313, 63, 65, hide],
    [1.705, 51, 54, hide],
    [1.78, 49, 51, hem],
    [1.811, 47, 49, shadow],
    [1.84, 35, 37, shadow],
  ]);
  finish('leather');
}

function jacket(g, p, finish) {
  const base = p.long ? green : 0x694632;
  const rows = [
    [719, 207, 153, slate],
    [732, 214, 154, hem],
    [758, 215, 157, base],
    [866, 187, 146, base],
    [908, 179, 129, base],
    [962, 176, 124, base],
    [1026, 171, 120, base],
    [1087, 173, 122, base],
    [1167, 184, 129, base],
    [1257, 198, 132, base],
    [1328, 210, 134, base],
    [1389, 212, 123, base],
    [1414, 152, 102, base],
    [1432, 92, 88, base],
    [1424, 54, 58, shadow],
  ];
  g.strip(rows.length, 26, (i, t) => {
    const [y, w, r, tint] = rows[i];
    const fold = (i < 4 ? 0.045 : 0.017) * sin(8 * t + 0.3 * i);
    const split = i < 4 ? (1 - i * 0.24) * max(0, abs(cos(t)) ** 5) : 0;
    return g.point(
      w * sin(t) * (1 + fold),
      y + 66 * split,
      p.depth(y) + r * cos(t) * (1 + fold),
      tint,
      p.spine(y),
      0.97 + 0.045 * cos(8 * t - 0.6 * i),
    );
  });
  finish(p.long ? 'cloth' : 'leather');
  const collar = p.long ? 0x38593d : slate;
  const scarf = [
    [1305, 201, 142, shadow],
    [1314, 211, 151, hem],
    [1323, 213, 154, linen],
    [1332, 216, 151, collar],
    [1352, 221, 153, collar],
    [1363, 221, 142, shadow],
    [1380, 232, 149, collar],
    [1391, 228, 140, collar],
    [1415, 183, 125, p.long ? green : team],
    [1438, 146, 118, collar],
    [1457, 127, 109, p.long ? 0x59724a : team],
    [1482, 113, 91, collar],
    [1476, 65, 68, collar],
  ];
  g.strip(scarf.length, 28, (i, t) => {
    const [y, w, r, c] = scarf[i];
    const k = sin(t * 7 - 0.56 * i) + 0.6 * cos(t * 3 + 0.9 * i);
    return g.point(
      (w + 4 * k) * sin(t),
      y - (1 - i / 13) * (24 * cos(2 * t) + 16 * cos(t) + 10 * sin(3 * t - 0.6)) + 6 * sin(t * 4 + i * 0.9),
      p.depth(y) + (r + 6 * k) * cos(t),
      c,
      'Spine2',
      0.95 + 0.078 * k,
    );
  });
  finish('cloth');
}

export function ranger(id, root, bones) {
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = { ...cut, long: id === 'longbow', breeches: 0x624939, boot: 281 };
      for (const side of ['Left', 'Right']) {
        pants(g, p, side, finish);
        sleeves(g, p, side, finish);
      }
      jacket(g, p, finish);
      belt(g, p, finish);
      cap(g, p, finish);
      caseBelt(g, p, finish);
      details(g, p, root, finish);
      if (p.long) mantle(g, p, finish);
    },
    id === 'longbow' ? 4410 : 3890,
  );
}
