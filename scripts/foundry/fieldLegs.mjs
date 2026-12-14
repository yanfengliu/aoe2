import { team, slate, trim } from './joinery.mjs';
import { armPattern } from './regaliaLimbs.mjs';

const { cos, sin } = Math;
const lining = 0x593127,
  flax = 0xe4caa1,
  gold = 0xeda949,
  jade = 0x29847a;

export function sleeves(g, p, side, finish) {
  const { sleeve } = armPattern(g, p, side);
  if (p.long) {
    sleeve([
      [-0.42, 0, 0, slate],
      [-0.32, 59, 72, team],
      [-0.1, 72, 83, team],
      [0.12, 77, 82, team],
      [0.41, 72, 73, team],
      [0.73, 72, 74, team],
      [0.88, 78, 78, slate],
      [0.97, 77, 73, team],
      [1.08, 76, 78, team],
      [1.22, 79, 82, team],
      [1.26, 73, 79, slate],
      [1.35, 76, 78, team],
      [1.44, 69, 66, team],
      [1.5, 58, 58, slate],
      [1.58, 52, 55, flax],
      [1.72, 44, 46, flax],
      [1.89, 41, 41, flax],
    ]);
    sleeve([
      [1.42, 73, 71, slate],
      [1.46, 70, 69, trim],
      [1.49, 62, 65, slate],
      [1.51, 55, 55, slate],
    ]);
    finish('cloth');
    sleeve([
      [1.4, 74, 72, gold],
      [1.43, 72, 72, gold],
    ]);
    finish('gold');
  } else {
    sleeve([
      [0.44, 57, 62, p.skin],
      [0.53, 68, 68, p.skin],
      [0.72, 63, 64, p.skin],
      [0.96, 55, 56, p.skin],
      [1.04, 49, 51, p.skin],
      [1.26, 52, 53, p.skin],
      [1.57, 41, 42, p.skin],
      [1.89, 34, 36, p.skin],
    ]);
    finish('skin');
    sleeve([
      [-0.4, 0, 0, slate],
      [-0.34, 58, 63, slate],
      [-0.19, 75, 85, team],
      [0.08, 79, 87, team],
      [0.31, 78, 82, team],
      [0.46, 79, 82, team],
      [0.5, 81, 83, flax],
      [0.55, 81, 83, flax],
      [0.59, 80, 81, slate],
      [0.61, 64, 67, lining],
    ]);
    finish('cloth');
    sleeve([
      [1.31, 52, 55, lining],
      [1.35, 58, 58, jade],
      [1.4, 56, 58, jade],
      [1.57, 51, 52, jade],
      [1.8, 42, 45, jade],
      [1.82, 39, 41, lining],
    ]);
    finish('leather');
    sleeve([
      [1.32, 58, 61, gold],
      [1.36, 59, 60, gold],
    ]);
    sleeve([
      [1.73, 48, 49, gold],
      [1.79, 45, 47, gold],
    ]);
    finish('gold');
  }
}

export function leggings(g, p, side, finish) {
  const a = side + 'UpLeg',
    b = side + 'Leg';
  const hip = p.pose(a),
    knee = p.pose(b),
    ankle = p.pose(side + 'Foot');
  function panel(rows, n = 12) {
    g.strip(rows.length, n, (i, t) => {
      const [y, w, d, color] = rows[i];
      const high = y > knee.y,
        lower = high ? knee : ankle,
        upper = high ? hip : knee;
      const v = (y - lower.y) / (upper.y - lower.y);
      const x = (lower.x + v * (upper.x - lower.x)) * Math.min(1, 1 - Math.max(0, y - 750) / 382),
        z = lower.z + v * (upper.z - lower.z);
      const r = 1 + 0.026 * cos(t * 5 + i * 0.68);
      const f = (y - knee.y + 57) / 112;
      return g.point(x + r * w * sin(t), y, z + r * d * cos(t), color, f <= 0 ? b : f >= 1 ? a : [b, a, f]);
    });
  }
  const { skin } = p;
  if (p.long) {
    panel([
      [321, 53, 55, lining],
      [371, 61, 61, lining],
      [377, 77, 81, slate],
      [406, 84, 89, flax],
      [426, 78, 87, flax],
      [477, 87, 93, flax],
      [526, 89, 94, flax],
      [618, 93, 102, flax],
      [740, 83, 95, flax],
      [845, 80, 90, flax],
      [931, 69, 81, lining],
    ]);
    finish('cloth');
  } else {
    panel([
      [113, 36, 39, skin],
      [177, 39, 40, skin],
      [255, 49, 52, skin],
      [334, 59, 64, skin],
      [406, 53, 54, skin],
      [450, 58, 62, skin],
      [491, 60, 67, skin],
      [573, 68, 76, skin],
      [673, 68, 76, skin],
      [708, 57, 67, skin],
    ]);
    finish('skin');
    panel([
      [176, 42, 46, slate],
      [187, 46, 49, flax],
      [203, 46, 51, team],
      [242, 52, 56, team],
      [250, 56, 59, slate],
      [297, 60, 65, team],
      [309, 63, 66, slate],
      [372, 63, 69, team],
      [392, 60, 65, flax],
      [397, 55, 56, lining],
    ]);
    panel([
      [615, 80, 89, lining],
      [625, 87, 93, slate],
      [643, 88, 96, flax],
      [651, 87, 97, slate],
      [774, 88, 98, slate],
      [855, 76, 91, slate],
      [938, 65, 77, slate],
    ]);
    finish('cloth');
  }
}
