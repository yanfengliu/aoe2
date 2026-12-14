import { team, trim, slate } from './joinery.mjs';
import { fabricQuad } from './apron.mjs';
const { sin, cos, abs } = Math;
const hip = 'Hips',
  chest = 'Spine2',
  spine = 'Spine',
  top = 'Spine1',
  panel = 'Apron';
const linen = 0xf2dfb7,
  seam = 0xc0a477;
const upper = (y) =>
  y < 740
    ? hip
    : y < 816
      ? [hip, spine, (y - 740) / 76]
      : y < 936
        ? [spine, top, (y - 816) / 120]
        : y < 1056
          ? [top, chest, (y - 936) / 120]
          : chest;
// Overlap the layers at the waist. The dress and apron must bend
// together when the wearer leans forward over a tool or a berry bush.
function waist(y) {
  if (y < 730) return [hip, panel, Math.min(1, (740 - y) / 140)];
  if (y < 845) return [hip, spine, (y - 730) / 115];
  return upper(y);
}
function gown(g) {
  const rows = [
    [248, 258, 207, 19],
    [259, 259, 208, 19],
    [267, 260, 210, 19],
    [275, 260, 210, 18],
    [288, 255, 207, 17],
    [359, 251, 196, 17],
    [471, 237, 181, 15],
    [589, 225, 171, 13],
    [704, 217, 164, 12],
    [766, 211, 160, 11],
    [813, 189, 144, 7],
    [861, 170, 131, 4],
    [902, 168, 128, 2],
    [927, 174, 135, 4],
    [967, 177, 138, 4],
    [1024, 193, 152, 3],
    [1071, 195, 157, 3],
    [1113, 187, 141, 4],
    [1145, 181, 127, 6],
    [1182, 178, 108, 8],
    [1211, 163, 92, 6],
    [1233, 129, 86, 3],
    [1254, 78, 69, 2],
    [1252, 53, 52, 0],
  ];
  g.strip(rows.length, 32, (i, t) => {
    const [y, w, d, r] = rows[i],
      s = sin(t),
      c = cos(t);
    const pleat = sin(11 * t + i * 0.087 + 0.524 * sin(t * 4.1));
    const hem = (10 * cos(4 * t) + 5 * sin(t * 9) + 7 * c + 42 * Math.max(0, -c)) * Math.max(0, (730 - y) / 480);
    const lift = y < 860 ? Math.min(1, (865 - y) / 281) : 0;

    const weight = lift * Math.min(1, Math.max(0, -c * 1.8));
    const carry = lift * Math.min(1, Math.max(0, c * 1.97));
    const bind = y >= 690 ? waist(y) : c > 0 ? [hip, panel, carry * 0.86] : [hip, 'Train', weight];
    const tint = i === 1 || i === 3 ? trim : i === 0 || i === 4 || i === 20 ? slate : i >= 21 ? linen : team;
    const fold = i > 19 ? 7 * sin(6 * t) : i > 12 ? 6 * sin(5 * t + i * 0.31) : 0;
    return g.point(
      s * (w + pleat * r * 0.8),
      y + hem + fold,
      c * (d + pleat * r * (c > 0 ? 0.55 : 0.68) + Math.max(0, -c) * Math.max(0, (640 - y) / 390) * 23) + 14,
      tint,
      bind,
      i >= 21 ? 0.934 + pleat * 0.095 : 1,
    );
  });
}
function longSleeve(g, s) {
  const name = s > 0 ? 'Left' : 'Right',
    a = name + 'Arm',
    b = name + 'ForeArm';
  const rows = [
    [97, 0, 57],
    [137, 0, 71],
    [168, 0, 76],
    [187, -3, 78],
    [212, -4, 75],
    [246, -3, 71],
    [301, -4, 69],
    [371, -3, 61],
    [398, -6, 66],
    [418, -5, 57],
    [443, -4, 60],
    [470, 0, 62],
    [536, 1, 57],
    [562, 1, 54],
    [574, 0, 48],
    [578, 0, 53],
    [586, 0, 52],
    [605, 0, 47],
    [611, 0, 46],
    [610, 0, 32],
  ];
  g.strip(
    rows.length,
    12,
    (i, t) => {
      const [x, y, w] = rows[i];
      const r = w + (i < 15 ? 3.4 : 1.1) * sin(t * 5 + i * 0.23);
      const joint =
        i < 6 ? [chest, a, [0, 0.075, 0.26, 0.46, 0.77, 0.946][i]] : x < 371 ? a : x < 470 ? [a, b, (x - 371) / 99] : b;
      return g.point(
        (x + 3 * sin(3 * t)) * s,
        1192 + y + sin(t) * r,
        11.8 - cos(t) * r,
        i >= 15 ? (i === 16 ? linen : seam) : i === 14 ? trim : team,
        joint,
      );
    },
    s < 0,
  );
}
function linenApron(g) {
  const rows = [
    [382, 199, 257, 17],
    [389, 200, 257, 17],
    [395, 200, 255, 16],
    [406, 199, 254, 16],
    [413, 198, 254, 16],
    [456, 195, 247, 15],
    [568, 191, 233, 13],
    [670, 183, 214, 12],
    [746, 178, 212, 10],
    [803, 166, 196, 9],
    [856, 146, 173, 6],
    [890, 140, 155, 3],
  ];
  const n = 18;
  for (const inside of [false, true])
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, r] = rows[j];
      for (let i = 0; i <= n; i++) {
        const u = (2 * i) / n - 1,
          fold = sin(13.4 * u + 0.16 * j + sin(4 * u + 0.32));
        const tilt = 5 * sin(3.7 * u) + 2 * cos(13 * u);
        const z = d - (y < 813 ? 71 : 55) * u * u + fold * r * 0.789;
        const bind = y < 690 ? [panel, (u > 0 ? 'Left' : 'Right') + 'UpLeg', abs(u) * 0.055] : waist(y);
        const k = g.point(
          u * w,
          y + tilt,
          z - (inside ? 4 : 0),
          j === 1 || j === 3 ? seam : linen,
          bind,
          0.928 + 0.1 * fold - 0.06 * abs(u),
        );
        if (j && i) fabricQuad(g, k, n + 1, inside);
      }
    }
  const sash = [
    [860, 178, 141],
    [866, 188, 150],
    [883, 187, 149],
    [904, 187, 149],
    [911, 182, 145],
  ];
  g.strip(sash.length, 20, (i, t) => {
    const [y, w, d] = sash[i];
    return g.point(
      w * sin(t),
      y + 3 * sin(t * 3 + i),
      d * cos(t) + 14,
      i === 3 ? seam : linen,
      upper(y),
      0.936 + 0.073 * cos(5 * t + i),
    );
  });
  g.blob(top, seam, 9, 877, -143, 28, 24, 15, 9, 6);
  for (const side of [-1, 1]) {
    g.blob(top, linen, side * 41 + 9, 883, -144, 38, 21, 12, 8, 5, side * 0.42);
  }
}
export function workDress(g) {
  gown(g);
  longSleeve(g, 1);
  longSleeve(g, -1);
  linenApron(g);
}
