import { armPattern } from './regaliaLimbs.mjs';
import { team, slate, trim } from './joinery.mjs';
import { studioPart, studioPiece } from './regaliaTrim.mjs';

const { cos, sin, max, abs } = Math;
const brass = 0xc89548,
  bronze = 0x916338,
  grey = 0x7b8789,
  iron = 0x384145,
  black = 0x20202a;
const bone = 0xd9bd8d,
  silk = 0xe9d8b8,
  tan = 0xab7848,
  hide = 0x774033,
  lacquer = 0x652421;
const ember = 0x91362a,
  forest = 0x284640,
  shade = 0x493027;

// Fit the same sleeve seams to the extended arm and the bent forearm.
function jacket(g, p, side, finish) {
  const { sleeve, root, elbow, joint } = armPattern(g, p, side);
  const cloth = p.silk ? forest : p.lacquer ? black : p.ride ? 0xcfc2a4 : p.mail ? 0x596260 : team;
  const trimColor = p.lacquer ? ember : p.silk ? bone : trim;
  const d = p.ride || p.silk ? 12 : 0;
  sleeve(
    [
      [-0.439, 0, 0, cloth],
      [-0.24, 71, 75, cloth],
      [-0.122, 94, 99, cloth],
      [0.11, 103 + d, 98 + d, cloth],
      [0.292, 97 + d, 106 + d, cloth],
      [0.383, 104 + d, 98 + d, trimColor],
      [0.418, 104 + d, 99 + d, team],
      [0.44, 100 + d, 99 + d, team],
      [0.477, 91 + d, 90 + d, cloth],
      [0.693, 87 + d, 85 + d, cloth],
      [0.862, 82 + d, 81 + d, cloth],
      [0.96, 75, 72, cloth],
      [1.05, 82, 75, cloth],
      [1.132, 74, 72, cloth],
      [1.186, 71, 73, trimColor],
      [1.212, 73, 71, team],
      [1.252, 64, 63, black],
      [1.47, 57, 55, cloth],
      [1.621, 52, 51, cloth],
      [1.86, 37, 39, cloth],
    ],
    14,
  );
  finish('cloth');
  const coat = p.lacquer ? lacquer : p.mail || p.ride ? grey : hide;
  const edging = p.mail ? iron : bronze;
  sleeve([
    [1.196, 67, 64, black],
    [1.227, 79, 73, edging],
    [1.255, 78, 75, coat],
    [1.336, 72, 71, coat],
    [1.402, 66, 67, coat],
    [1.496, 62, 65, edging],
    [1.52, 63, 66, coat],
    [1.772, 53, 53, coat],
    [1.796, 54, 52, edging],
    [1.819, 51, 52, black],
    [1.895, 41, 44, coat],
  ]);
  finish(p.ride || p.mail ? 'metal' : 'leather');
  if (p.lacquer) {
    // Turn the warden's overlapping shoulder panels onto the arm. The
    // source is in a vertical pose and the animation bind pose is horizontal.
    const which = side === 'Left' ? 1 : -1;
    studioPiece(g, studioPart('samurai-warden', side + 'Arm'), joint, (_, color) => (q) => [
      root.x + which * (48 - 717 * q.y),
      root.y + 24 + 759 * q.x * which,
      root.z + q.z * 863,
      color === 0xd6a944 ? brass : ember,
    ]);
    finish('leather');
  }
  if (p.ride || p.mail) {
    sleeve([
      [-0.255, 62, 67, iron],
      [-0.164, 103, 103, grey],
      [-0.03, 115, 117, grey],
      [0.052, 118, 123, grey],
      [0.116, 120, 123, brass, 7],
      [0.174, 119, 123, iron, 7],
      [0.202, 108, 120, grey, 12],
      [0.293, 114, 119, grey, 19],
      [0.318, 119, 123, brass, 19],
      [0.351, 107, 116, iron, 23],
    ]);
    finish('metal');
  }
  if (p.silk) {
    for (const k of [0.077, 0.176, 0.266]) {
      const x = root.x + (elbow.x - root.x) * k;
      g.tube(
        joint,
        team,
        [-1, -0.48, 0, 0.48, 1].map((t) => [
          x,
          root.y + (p.silk ? 104 : 111) * cos(t),
          root.z + (p.silk ? 106 : 111) * sin(t),
          5,
        ]),
        5,
      );
    }
    finish('cloth');
  }
}

export function coatSleeves(g, p, finish) {
  for (const side of ['Left', 'Right']) jacket(g, p, side, finish);
}

// Thin plates are laced into overlapping courses around the rib cage.
// The back opens for the shoulder blades, the front dips at the throat.
export function doublet(g, p, finish) {
  const base = p.waist,
    length = p.shoulder - base;
  const tint = p.ride ? grey : p.lacquer ? lacquer : p.silk ? forest : p.mail ? iron : hide;
  const form = (r, t, extra = 0) => {
    const n = cos(t);
    const sag = max(0, r - 0.675) ** 2 * (290 * n ** 2 + 213 * max(0, n) ** 6);
    const y = base + r * length - sag;
    const w = (178 + 38 * r + extra) * p.scale;
    const d = (119 + 29 * r + extra) * p.scale;
    return [w * sin(t), y, p.depth(y) + d * n];
  };
  const jacket = [
    [-0.186, -2, black],
    [-0.04, 1, tint],
    [0.12, 7, tint],
    [0.441, 7, tint],
    [0.584, 12, tint],
    [0.784, 5, tint],
    [0.934, 8, tint],
    [0.97, 6, bronze],
    [1, 0, tint],
    [1.07, -42, tint],
    [1.106, -82, black],
  ];
  g.strip(jacket.length, 24, (i, t) => {
    const [r, thick, c] = jacket[i];
    const [x, y, z] = form(r, t, thick);
    return g.point(x, y, z, c, p.spine(y), 0.989 + 0.041 * sin(12 * t + 0.83 * i));
  });
  finish(p.ride || p.mail ? 'metal' : 'leather');
  if (p.ride) {
    // The raised central seam narrows toward the waist.
    const rows = [
      [0.11, 9, iron],
      [0.14, 17, brass],
      [0.173, 16, iron],
      [0.35, 15, grey],
      [0.462, 18, grey],
      [0.628, 17, grey],
      [0.71, 14, grey],
      [0.83, 13, grey],
      [0.921, 11, grey],
      [0.962, 9, brass],
      [0.98, 6, grey],
    ];
    g.strip(rows.length, 26, (i, t) => {
      const [r, a, c] = rows[i];
      const [x, y, z] = form(r, t, a + cos(t * 2) * 2);
      return g.point(x, y, z + 13 * max(0, cos(t)) ** 18, c, p.spine(y));
    });
    finish('metal');
  } else {
    const n = p.lacquer ? 7 : p.silk ? 6 : p.mail ? 5 : 4;
    const key = p.lacquer ? 0x60221e : p.silk ? 0x764132 : p.mail ? 0x526061 : 0x9a6039;
    const binding = p.lacquer ? 0x9c5434 : p.silk ? tan : p.mail ? grey : 0xac7b59;
    for (let j = 0; j < n; j++) {
      const seam = 0.112 + (0.812 * j) / n;
      const strip = [
        [0, 16, black],
        [0.073, 22, binding],
        [0.164, 22, key],
        [0.907, 15, key],
        [1.022, 13, shade],
      ];
      g.strip(strip.length, 20, (i, t) => {
        const [cut, d, c] = strip[i];
        const [x, y, z] = form(seam + (0.812 * cut) / n, t, d);
        return g.point(x, y, z, c, p.spine(y), 0.96 + 0.043 * sin(t * 10));
      });
    }
    finish(p.mail ? 'metal' : 'leather');
    // Narrow ties carry the team color without turning lacquered scales blue.
    for (let s of [-1, 1])
      for (let a of [0.26, 0.683, 1.116, 2.452, 2.86]) {
        let last;
        for (let j = 0; j < 2 * n; j++) {
          const r = 0.113 + ((j + 0.2) * 0.811) / (2 * n);
          const line = [-0.024, 0.024].map((offset) => {
            const [x, y, z] = form(r, s * a + offset + sin(j * 1.713) * 0.019, j % 2 === 0 ? 25 : 22);
            return g.point(x, y, z, p.mail ? brass : team, p.spine(y));
          });
          if (last) {
            g.face(last[0], last[1], line[0]);
            g.face(line[0], last[1], line[1]);
          }
          last = line;
        }
      }
    finish(p.mail ? 'gold' : 'cloth');
  }
  // A standing collar closes the gap at the nape.
  const dye = p.ride ? bone : p.lacquer ? slate : p.silk ? bone : p.mail ? iron : team;
  const collar = [
    [-66, 178, 141, black],
    [-47, 181, 144, dye],
    [-33, 159, 134, trim],
    [-22, 152, 119, dye],
    [3, 146, 115, dye],
    [22, 125, 97, dye],
    [38, 103, 96, dye],
    [56, 101, 96, p.ride ? silk : bronze],
    [69, 83, 80, shade],
  ];
  g.strip(collar.length, 24, (i, t) => {
    const [v, w, d, c] = collar[i];
    const y = p.shoulder + v - (1 - i / 10) * 71 * max(cos(t - 0.231), 0) ** 6;
    const fold = (p.ride ? 8 : 4) * sin(10 * t + 0.413 * i);
    return g.point((w + fold) * sin(t) * p.scale, y + 0.64 * fold, p.depth(y) + (d + fold) * cos(t), c, 'Spine2');
  });
  finish('cloth');
}

// Silk bands wrap the shin from the top of the ankle boot. The
// front ridge and two raised hems are part of the moving leg.
export function gaiter(g, p, side, finish) {
  const lo = side + 'Leg';
  const ankle = p.pose(side + 'Foot'),
    knee = p.pose(lo);
  const c = p.lacquer ? 0x4b2221 : p.silk ? 0x504338 : 0x654328;
  const edge = p.lacquer ? 0x9b5f35 : p.silk ? 0x9b805b : 0xb08861;
  const b = p.boot + 13;
  const rows = [
    [0, 54, 55, black],
    [0.04, 71, 72, c],
    [0.082, 73, 71, edge],
    [0.148, 74, 71, c],
    [0.228, 69, 70, c],
    [0.276, 71, 73, edge],
    [0.309, 74, 72, c],
    [0.455, 73, 72, c],
    [0.579, 74, 75, c],
    [0.683, 77, 82, c],
    [0.753, 79, 85, c],
    [0.782, 81, 83, edge],
    [0.844, 78, 82, c],
    [0.962, 74, 76, c],
    [1, 69, 61, black],
  ];
  g.strip(rows.length, 12, (i, t) => {
    const [r, w, h, d] = rows[i];
    const peak = p.lacquer ? max(0, cos(t)) ** 14 : 0;
    const y = b + (knee.y - b - 21) * r + 16 * r ** 4 * peak;
    const u = (y - ankle.y) / (knee.y - ankle.y);
    return g.point(
      ankle.x + u * (knee.x - ankle.x) + w * sin(t),
      y,
      ankle.z + u * (knee.z - ankle.z) + h * cos(t) + peak * 14,
      d,
      lo,
      0.951 + 0.075 * sin(t * 4),
    );
  });
  finish('leather');
}
