import { Anatomy } from './anatomy.mjs';
import { Bone } from 'three';
import { team, trim, slate } from './joinery.mjs';
const spine = 'Spine',
  brown = 0x512e1c,
  edge = 0x95613a,
  brass = 0xddad55;
const { sin, cos } = Math;
export function mounts(
  bones,
  frame = {
    center: [0, 1.422, -0.032],
    left: [0.407, 0.832, 0.285],
    right: [-0.411, 0.845, 0.286],
    reins: [0.211, 1.739, 0.383],
  },
) {
  const pivot = bones.find((b) => b.name === spine);
  const finishes = {};
  function finish(material, draw) {
    const start = g.indexCount;
    draw();
    (finishes[material] ??= []).push(start, g.indexCount);
  }
  function anchor(name, x, y, z) {
    const joint = new Bone();
    joint.name = name;
    pivot.add(joint);
    joint.updateWorldMatrix(true, false);
    const id = bones.length;
    bones.push(joint);
    return [id, x, y, z];
  }
  // One joint controls a pair of rein ends at equal distances from the centerline.
  const [halfSpan, y, z] = frame.reins;
  const seat = frame.center
    ? {
        joint: bones.indexOf(pivot),
        center: [...frame.center],
        left: anchor('LeftIron', ...frame.left),
        right: anchor('RightIron', ...frame.right),
        reins: anchor('Reins', 0, y, z),
        halfSpan,
      }
    : { reins: anchor('Reins', 0, y, z) };
  const g = new Anatomy(bones);
  // The curve is fixed in the bind pose. Blend each ring from the muzzle
  // to the moving grip. The end coordinates also set the joint's span.
  function rein(side, color, radius, segments, a, b, c) {
    const rows = Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments,
        u = 1 - t;
      const at = (j, d) => a[j] * u * u * u + 3 * b[j] * u * u * t + 3 * c[j] * u * t * t + d * t * t * t;
      const joint = i === 0 ? 'Head' : i === segments ? 'Reins' : ['Head', 'Reins', t * t * (3 - 2 * t)];
      return [side * at(0, halfSpan), at(1, y), at(2, z), radius, radius * 0.932, joint];
    });
    g.tube('Head', color, rows, 5);
  }
  return { g, seat, finishes, finish, rein };
}
export function drawSeat(g, gear, armoured) {
  const { finish, seat } = gear;
  finish('cloth', () => {
    // Each loop follows the ribs from one hem up across the spine.
    const rows = [
      [-0.416, slate],
      [-0.395, slate],
      [-0.382, armoured ? brass : trim],
      [-0.36, armoured ? brass : trim],
      [-0.342, team],
      [-0.286, team],
      [-0.246, team],
      [-0.196, team],
      [-0.164, team],
      [-0.099, team],
      [-0.061, team],
      [0, team],
      [0.079, team],
      [0.148, team],
      [0.217, team],
      [0.246, trim],
      [0.268, slate],
    ];
    for (const side of [-1, 1]) {
      const ribs = [
        [0, 1.39],
        [0.117, 1.368],
        [0.204, 1.321],
        [0.274, 1.25],
        [0.314, 1.166],
        [0.334, 1.097],
        [0.348, 1.042],
        [0.352, 0.982],
        [0.353, 0.948],
        [0.352, 0.927],
        [0.357, 0.907],
        [0.352, 0.887],
      ];
      let prev = [];
      rows.forEach(([z, tint], j) => {
        const fold = Math.cos(z * 41) * 0.009 + 0.005 * sin(z * 19);
        const col = ribs.map(([w, y], i) => {
          const f = i / (ribs.length - 1);
          const lip = armoured ? brass : trim;
          const tone = i >= 10 ? slate : i === 9 && j > 1 && j < rows.length - 2 ? lip : tint;
          const lift =
            Math.max(0, z - 0.08) * 0.309 + Math.max(0, -z - 0.232) * 0.242 + 0.047 * Math.max(0, (z + 0.26) * f);
          const pleat = fold * f * f + 0.024 * Math.pow(f, 4) * Math.max(-z, 0);
          const pocket = 0.018 * cos(z * 15 + 0.2) * f * f;
          return g.point(side * (w + pleat), y + lift + pocket, z - f * 0.023, tone, spine);
        });
        if (j > 0)
          for (let i = 1; i < col.length; i++) {
            const [a, b] = side > 0 ? [i, i - 1] : [i - 1, i];
            g.face(prev[a], prev[b], col[b]);
            g.face(prev[a], col[b], col[a]);
          }
        prev = col;
      });
    }
  });
  finish('leather', () => {
    g.blob(spine, brown, 0, 1.37, -0.032, 0.258, 0.052, 0.286, 16, 5);
    for (const end of [-1, 1]) {
      const y = end > 0 ? 1.454 : 1.492,
        z = end > 0 ? 0.192 : -0.26;
      const arc = [
        [-0.224, 1.297, z, 0.02],
        [-0.181, 1.403, z, 0.048],
        [-0.108, y - 0.017, z, 0.046],
        [0, y, z, 0.039],
        [0.108, y - 0.017, z, 0.046],
        [0.181, 1.403, z, 0.048],
        [0.224, 1.297, z, 0.02],
      ];
      g.tube(spine, edge, arc, 8);
    }
    // Follow the widening rib cage down to the belly and tuck the ends under the saddle.
    const belly = Array.from({ length: 23 }, (_, i) => {
      const t = -1.72 + (3.44 * i) / 22;
      return [(0.322 + 0.036 * cos(t)) * sin(t), 1.045 - 0.322 * cos(t), 0.108, 0.009, 0.028];
    });
    g.tube(spine, brown, belly, 6);
  });
  for (const side of [-1, 1]) iron(g, gear, side, side > 0 ? seat.left : seat.right);
}
export function iron(g, { finish }, side, [, x, y, z], points) {
  const joint = side > 0 ? 'LeftIron' : 'RightIron';
  finish('leather', () => {
    g.tube(
      spine,
      brown,
      points ?? [
        [side * 0.132, 1.407, 0.075, 0.026, 0.012],
        [side * 0.3, 1.259, 0.091, 0.023, 0.011],
        [side * 0.382, 1.116, 0.165, 0.023, 0.011, [spine, joint, 0.53]],
        [x, y + 0.137, z, 0.019, 0.01, joint],
      ],
      6,
    );
  });
  finish('metal', () => {
    const steel = 0x898782;
    g.tube(
      joint,
      steel,
      [
        [-0.067, -0.006],
        [0, -0.006],
        [0.067, -0.006],
      ].map(([dx, h]) => [x + dx, y + h, z, 0.009, 0.027]),
      8,
    );
    const loop = [
      [-0.064, -0.005],
      [-0.07, 0.038],
      [-0.056, 0.092],
      [-0.024, 0.126],
      [0, 0.138],
      [0.024, 0.126],
      [0.056, 0.092],
      [0.07, 0.038],
      [0.064, -0.005],
    ];
    g.tube(
      joint,
      steel,
      loop.map(([dx, h]) => [x + dx, y + h, z, 0.009]),
      6,
    );
  });
  finish('gold', () => g.blob(joint, brass, x, y + 0.136, z, 0.021, 0.019, 0.02, 7, 4));
}
