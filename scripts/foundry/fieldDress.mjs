import { team, slate, trim } from './joinery.mjs';
import { tailored } from './cut.mjs';
import { leggings, sleeves } from './fieldLegs.mjs';
import { accents } from './fieldTrim.mjs';
import { complexion } from './portrait.mjs';
const { sin, cos, abs, min, max } = Math;
const flax = 0xe8d3a6,
  sand = 0xc4a475;

function coat(g, p, finish) {
  const c = p.long ? team : flax,
    d = p.long ? slate : sand;
  const rows = [
    [933, 177, 131, d],
    [968, 173, 131, d],
    [1045, 166, 126, c],
    [1088, 177, 133, c],
    [1150, 184, 134, c],
    [1230, 202, 139, c],
    [1300, 211, 142, c],
    [1346, 214, 132, c],
    [1386, 181, 115, c],
    [1404, 124, 95, team],
    [1421, 85, 77, slate],
    [1425, 65, 63, slate],
  ];
  g.strip(rows.length, 24, (j, a) => {
    const [y, w, r, tint] = rows[j];
    const f = sin(a * 12 - 1.57 + j * 3.14);
    const fold = p.long ? 0.016 * sin(a * 8 + j * 0.58) : 0.022 * f;
    const t = 1 + fold;
    return g.point(
      t * w * sin(a),
      y - (j > 7 ? 17 * max(cos(a), 0) : 0),
      t * r * cos(a),
      tint,
      p.spine(y),
      tint === flax ? 0.946 + 0.113 * f : 1,
    );
  });
  finish('cloth');
  const skirt = p.long
    ? [
        [588, 234, 187, slate],
        [598, 235, 188, 0xd5a057],
        [604, 235, 187, slate],
        [619, 233, 187, trim],
        [627, 233, 187, slate],
        [661, 230, 184, team],
        [732, 226, 178, team],
        [844, 220, 172, team],
        [951, 194, 148, team],
        [993, 171, 134, slate],
      ]
    : [
        [711, 229, 176, slate],
        [721, 229, 178, trim],
        [735, 227, 176, team],
        [808, 226, 168, team],
        [847, 218, 157, slate],
        [935, 193, 149, flax],
        [993, 171, 134, sand],
      ];
  // Integrate piping into the hem itself. Three close columns either
  // side of the centre keep the strip narrow under an asymmetric stride.
  const braid = [0.018, 0.028, 0.068];
  const angles = Array.from({ length: 40 }, (_, k) => (k * Math.PI) / 20);
  if (p.long) {
    angles.splice(1, 0, ...braid);
    angles.push(...[...braid].reverse().map((t) => Math.PI * 2 - t));
  }
  g.strip(skirt.length, angles.length, (j, _, k) => {
    const a = angles[k];
    const [y, w, r, tint] = skirt[j],
      x = sin(a),
      z = cos(a);
    const f = min(1, max(0, (988 - y) / 189));
    const t = 1 + 0.043 * f * sin(9 * a - j * 0.045) + 0.027 * f * cos(12 * a + 0.5);
    const leg = x > 0 ? 'LeftUpLeg' : 'RightUpLeg';
    const binding = f > 0 ? ['Hips', leg, f * min(1, abs(x) * 3.6)] : 'Hips';
    const hem = sin(5 * a) * 6 + 10 * z * z;
    const strip = Math.min(k, angles.length - k);
    const dye = p.long
      ? strip <= 1
        ? 0xf5ca7a
        : strip === 2
          ? slate
          : tint
      : j === 2 && k % 4 === 2
        ? 0xf2bb5a
        : tint;
    return g.point(w * x * t, y + f * hem, r * z * t, dye, binding);
  });
  finish('cloth');
}

export function fieldDress(id, bones) {
  return tailored(id, bones, (g, cut, finish) => {
    const p = { ...cut, long: id === 'janissary', skin: complexion(id) };
    for (const side of ['Left', 'Right']) {
      leggings(g, p, side, finish);
      sleeves(g, p, side, finish);
    }
    coat(g, p, finish);
    accents(g, p, finish);
  });
}
