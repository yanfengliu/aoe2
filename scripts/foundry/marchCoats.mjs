import { armPattern } from './regaliaLimbs.mjs';
import { tails as panel } from './surcoats.mjs';
import { studioPart, studioPiece } from './regaliaTrim.mjs';
import { team, slate } from './joinery.mjs';

const { cos, sin, max } = Math;
const linen = 0xdfc07f,
  hide = 0x7f5033,
  binding = 0x9f7047,
  dark = 0x372921,
  oak = 0x593b2a;
const edge = 0xc0c4bc,
  bright = 0x929ca3,
  steel = 0x69777e,
  iron = 0x475459,
  gold = 0xc19b57;

export function tails(g, p, finish) {
  const hip = p.pose('Hips');
  g.blob('Hips', 0x48362b, 0, hip.y - 48, hip.z, 174 * p.scale, 128, 117, 12, 6);
  finish('cloth');
  const coat = { ...p, hemY: p.guard ? 604 : p.pike ? 561 : 612, horse: !p.pike, broad: p.grand };
  for (const sign of [-1, 1]) for (const front of [-1, 1]) panel(g, coat, sign, front, finish);
}

export function sleeve(g, p, side, finish) {
  const { sleeve, root, elbow, joint } = armPattern(g, p, side);
  const c = p.guard ? 0xad895d : team;
  sleeve([
    [-0.36, 0, 0, c],
    [-0.25, 67, 76, c],
    [-0.05, 97, 95, c],
    [0.153, 92, 96, c],
    [0.317, 86, 89, c],
    [0.437, 86, 88, c],
    [0.586, 76, 78, c],
    [0.691, 78, 81, slate, 7],
    [0.72, 77, 80, linen, 7],
    [0.746, 78, 81, team, 7],
    [0.796, 74, 74, team, 8],
    [0.824, 69, 71, c, 7],
    [0.933, 65, 70, c],
    [1, 66, 69, c],
    [1.047, 68, 66, c],
    [1.14, 63, 64, c],
    [1.237, 64, 64, c],
    [1.53, 54, 51, c],
    [1.907, 33, 32, c],
  ]);
  finish('cloth');
  sleeve([
    [1.13, 60, 59, oak],
    [1.152, 69, 67, binding],
    [1.183, 72, 67, hide],
    [1.269, 69, 63, hide],
    [1.29, 67, 63, dark],
    [1.313, 67, 63, hide],
    [1.394, 64, 61, hide],
    [1.646, 52, 53, hide],
    [1.669, 52, 54, oak],
    [1.762, 51, 51, binding],
    [1.8, 51, 50, hide],
    [1.87, 43, 43, dark],
    [1.882, 35, 35, dark],
  ]);
  finish('leather');
  const tint = p.guard ? hide : steel;
  sleeve([
    [-0.292, 59, 58, dark],
    [-0.192, 81, 89, tint],
    [-0.056, 101, 109, tint],
    [0.113, 105, 110, p.guard ? binding : bright],
    [0.181, 103, 111, tint, 7],
    [0.214, 105, 111, p.guard ? oak : iron, 8],
    [0.236, 102, 107, tint, 10],
    [0.305, 101, 105, tint, 14],
    [0.362, 99, 105, p.guard ? binding : edge, 17],
    [0.389, 99, 104, p.guard ? oak : iron, 17],
    [0.428, 95, 97, tint, 20],
    [0.485, 92, 97, tint, 22],
    [0.51, 94, 99, p.guard ? linen : edge, 20],
    [0.533, 86, 86, dark, 20],
  ]);
  finish(p.guard ? 'leather' : 'metal');
  for (const t of [-1.17, -0.555, 0.04, 0.644, 1.222]) {
    const x = root.x + (elbow.x - root.x) * 0.122;
    g.blob(joint, gold, x, root.y + cos(t) * 102 * p.scale, root.z + sin(t) * 107 * p.scale, 6, 6, 6, 6, 3);
  }
  finish('gold');
}

function vest(g, p, finish) {
  const h = p.waist,
    length = p.shoulder - h;
  const metal = p.grand,
    textile = metal ? steel : team;
  const rows = [
    [-0.185, 196, 135, slate],
    [-0.054, 181, 125, textile],
    [0.052, 182, 130, textile],
    [0.183, 180, 129, textile],
    [0.277, 185, 131, textile],
    [0.438, 194, 136, textile],
    [0.618, 204, 145, textile],
    [0.815, 213, 149, metal ? bright : textile],
    [0.942, 215, 141, textile],
    [1.02, 198, 123, textile],
    [1.074, 153, 111, metal ? iron : textile],
    [1.109, 86, 82, iron],
  ];
  g.strip(rows.length, 28, (i, t) => {
    const [r, w, d, c] = rows[i],
      y = h + length * r;
    const f = sin(t * 6 - 0.63 * i) + 0.5 * cos(t * 9 - 0.27 * i);
    const fold = p.grand ? 11 * max(0, cos(t)) ** 24 : 5 * f;
    return g.point(
      (w + fold * 0.5) * sin(t) * p.scale,
      y,
      p.depth(y) + (d + fold) * cos(t) * p.scale,
      c,
      p.spine(y),
      0.986 + 0.069 * f,
    );
  });
  finish(metal ? 'metal' : 'cloth');
  if (p.pike) {
    const bands = [
      [0.087, 185, 135, iron],
      [0.124, 197, 142, edge],
      [0.164, 194, 138, iron],
      [0.283, 198, 145, steel],
      [0.311, 196, 146, iron],
      [0.334, 202, 146, bright],
      [0.441, 206, 153, steel],
      [0.467, 202, 151, iron],
      [0.489, 211, 154, bright],
      [0.597, 216, 159, steel],
      [0.619, 217, 161, iron],
      [0.648, 223, 162, bright],
      [0.809, 224, 158, steel],
      [0.841, 226, 156, edge],
      [0.865, 213, 145, iron],
    ];
    g.strip(bands.length, 23, (i, t) => {
      const [u, w, r, c] = bands[i],
        y = h + u * length + 9 * sin(t) * sin(t);
      return g.point(w * sin(t) * p.scale, y, p.depth(y) + r * cos(t) * p.scale, c, p.spine(y));
    });
    finish('metal');
    for (const y of [h + 114, h + 198, h + 282])
      for (const t of [-0.81, -0.294, 0.294, 0.81]) {
        g.blob(
          p.spine(y),
          gold,
          (173 + 0.151 * (y - h)) * sin(t),
          y,
          p.depth(y) + (132 + 0.078 * (y - h)) * cos(t),
          5,
          6,
          6,
          5,
          3,
        );
      }
    finish('gold');
  }
}

function collar(g, p, finish) {
  const m = p.grand;
  const shadow = m ? iron : dark,
    c = m ? steel : p.guard ? 0x9d7648 : hide;
  const rows = [
    [-106, 177, 143, shadow],
    [-99, 199, 157, c],
    [-89, 211, 165, m ? gold : binding],
    [-76, 212, 164, c],
    [-59, 216, 162, c],
    [-51, 213, 159, shadow],
    [-44, 224, 161, c],
    [-23, 228, 160, c],
    [3, 209, 148, m ? edge : c],
    [18, 174, 137, c],
    [32, 154, 126, shadow],
    [39, 156, 128, m ? bright : binding],
    [61, 134, 116, c],
    [78, 109, 101, m ? edge : linen],
    [74, 76, 73, shadow],
  ];
  g.strip(rows.length, 27, (i, t) => {
    const [y, w, d, color] = rows[i];
    const height =
      p.shoulder + y - (p.pike ? 17 : 0) - (i < 11 ? (1 - i / 11) * (26 * cos(2 * t) + 33 * max(0, cos(t)) ** 4) : 0);
    const gather = m ? 0 : 3 * sin(8 * t - 0.778 * i);
    return g.point(
      (w + gather) * sin(t) * p.scale,
      height + gather,
      p.depth(height) + (d + gather + (p.pike && i < 6 ? 6 : 0)) * cos(t) * p.scale,
      color,
      'Spine2',
      0.947 + 0.01 * gather,
    );
  });
  finish(m ? 'metal' : p.guard ? 'cloth' : 'leather');
}

export function cuirass(g, p, finish) {
  vest(g, p, finish);
  collar(g, p, finish);
  if (p.grand) {
    for (const side of ['L', 'R']) {
      const wing = studioPart('winged-kite-shield', 'WingPlate' + side);
      studioPiece(g, wing, 'Spine2', (_, c) => (q) => {
        const x = q.x * 254;
        return [x, 1203 + q.y * 253, 169 + q.z * 226 - 0.00213 * x * x, c === 0xdfb54b ? gold : edge];
      });
    }
    finish('gold');
  } else if (p.guard) {
    const button = studioPart('royal-guard', 'GuardShako');
    studioPiece(g, button, 'Spine2', (m, c) => {
      if (c !== 0xe0b844 || m.position.y <= 0) return;
      return (q) => [q.x * 413, 1148 + q.y * 421, 99 + q.z * 261, gold];
    });
    finish('gold');
  }
}
