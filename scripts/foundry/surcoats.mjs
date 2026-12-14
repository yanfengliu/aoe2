import { team, trim, slate } from './joinery.mjs';
const { sin, cos, abs, max, min, PI } = Math;
const flax = 0xe4d6b9,
  hem = 0xac8a53;

function chest(g, p, finish) {
  const { waist, shoulder, depth, scale: d } = p;
  const length = shoulder - waist;
  const dye = p.broad ? trim : team;
  // Carry a draped surface under the shoulders and turn it back at
  // the neck. The lower binding follows the bend of the spine.
  const rows = [
    [-0.23, 155, 103, slate],
    [-0.16, 170, 112, dye],
    [-0.06, 176, 120, slate],
    [0.035, 178, 121, slate],
    [0.079, 188, 135, dye],
    [0.14, 181, 130, dye],
    [0.34, 186, 137, dye],
    [0.56, 201, 148, dye],
    [0.73, 207, 151, dye],
    [0.87, 198, 143, dye],
    [0.99, 181, 124, dye],
    [1.071, 139, 104, trim],
    [1.096, 96, 91, slate],
    [1.107, 75, 79, slate],
  ];
  // Use the same positions on both sides of each seam, with independent
  // thread colors. Adjacent vertices otherwise smear a stripe into the cloth.
  const stripes = p.broad
    ? [
        [0, 1, flax],
        [1, 11],
        [11, 13, flax],
        [13, 23],
        [23, 24, flax],
      ]
    : p.horse
      ? [
          [0, 2],
          [2, 3, flax],
          [3, 9],
          [9, 10, flax],
          [10, 14],
          [14, 15, flax],
          [15, 21],
          [21, 22, flax],
          [22, 24],
        ]
      : [[0, 24]];
  function yarn(i, k, thread) {
    const t = (k * PI) / 12;
    const [u, w, h, c] = rows[i];
    const sag = sin(2 * t + 0.6) * max(0, 1 - abs(u - 0.2) * 2) * 10;
    const y = waist + length * u + sag;
    const fold = (sin(9 * t + u) + 0.54 * sin(5 * t + u * 3.7)) * max(0.1, 1 - abs(u - 0.13) * 1.3);
    const z = depth(y) + (h + 8 * fold) * cos(t) * d;
    return g.point((w + 5 * fold) * sin(t) * d, y, z, i >= 11 ? slate : (thread ?? c), p.spine(y));
  }
  for (const [start, end, thread] of stripes) {
    let last;
    for (let i = 0; i < rows.length; i++) {
      const ring = [];
      for (let k = start; k <= end; k++) {
        const j = k - start;
        ring.push(yarn(i, k, thread));
        if (i && j) {
          g.face(last[j - 1], last[j], ring[j]);
          g.face(last[j - 1], ring[j], ring[j - 1]);
        }
      }
      last = ring;
    }
  }
  finish('cloth');
  // Embroidered neck binding and a shallow raised collar.
  g.strip(7, 22, (i, t) => {
    const [dy, w, h, c] = [
      [2, 182, 131, slate],
      [12, 181, 141, hem],
      [18, 178, 141, flax],
      [23, 174, 141, slate],
      [41, 151, 132, dye],
      [74, 121, 125, dye],
      [78, 89, 93, slate],
    ][i];
    const y = shoulder + dy - 20 * cos(t);
    return g.point(w * sin(t) * d, y, depth(y) + h * cos(t) * d, c, 'Spine2');
  });
  finish('cloth');
}

// The four open panels move with their own thigh. Leave a riding slit
// in front and behind instead of stretching a single skirt across the saddle.
export function tails(g, p, side, front, finish) {
  const d = max(0.975, p.scale);
  const hemY = p.hemY ?? (p.horse ? 675 : p.lean ? 563 : 605);
  const leg = side > 0 ? 'LeftUpLeg' : 'RightUpLeg';
  const dye = p.broad ? trim : team;
  const rows = [
    [hemY - 4, 256, 181, slate],
    [hemY + 8, 256, 183, hem],
    [hemY + 16, 256, 184, flax],
    [hemY + 26, 255, 184, dye],
    [hemY + 63, 251, 183, dye],
    [p.waist - (p.waist - hemY) * 0.456, 234, 171, dye],
    [p.waist - 112, 219, 153, dye],
    [p.waist - 42, 196, 139, dye],
    [p.waist - 3, 185, 125, slate],
  ];
  const steps = 8;
  let last, over;
  for (let i = 0; i < rows.length; i++) {
    const inset = [];
    const [height, w, h, color] = rows[i];
    const u = (p.waist - height) / (p.waist - hemY);
    const line = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const a = t * PI * 0.5 + (1 - t) * u * (p.horse ? 0.28 : 0.077);
      const s = side * front;
      const wave = (3 + 10 * u) * sin(a * 12 + 0.45 * s * (1 - t) + 0.71 * u);
      const y = height + u * (14 * sin(2 * a + 0.23 * s * (1 - t)) + 5 * cos(4 * a) + s * 6 * (1 - t));
      const bind = ['Hips', leg, min(1, max(0, (p.waist - 29 - y) / 157))];
      const c = k === 0 ? slate : color;
      const x = side * ((w + wave) * d - (p.lean ? 24 : 0) * (1 - u) ** 5) * sin(a);
      const z = p.depth(y) + front * (h + wave) * cos(a) * (d - (p.lean ? 0.123 : 0) * (1 - u) ** 5);
      line.push(k === 0 && p.broad ? undefined : g.point(x, y, z, c, bind));
      if (k <= 1 && p.broad) inset.push(g.point(x, y, z, flax, bind));
      if (!i || !k) continue;
      const a0 = s > 0 ? k - 1 : k,
        b0 = s > 0 ? k : k - 1;
      const before = p.broad && k === 1 ? over : last,
        after = p.broad && k === 1 ? inset : line;
      g.face(before[a0], before[b0], after[b0]);
      g.face(before[a0], after[b0], after[a0]);
    }
    last = line;
    over = inset;
  }
  finish('cloth');
}

export function surcoat(g, p, finish) {
  // A continuous seat remains visible through the slit in a wide stance.
  const hip = p.pose('Hips');
  g.blob('Hips', 0x38424a, 0, hip.y - 32, hip.z, 166 * p.scale, 117 * p.scale, 104 * p.scale, 12, 5);
  finish('cloth');
  chest(g, p, finish);
  for (const side of [-1, 1]) for (const front of [-1, 1]) tails(g, p, side, front, finish);
}
