import { team, slate, trim } from './joinery.mjs';
const { sin, cos, pow, abs, min, max } = Math;

function baldric(g, p, finish, rows) {
  const leather = 0x613b23,
    edge = 0xbf935d,
    dark = 0x37221c;
  const colors = p.sash
    ? [slate, trim, team, team, 0x37746b, team, team, trim, slate]
    : [dark, edge, leather, leather, leather, leather, leather, edge, dark];
  const width = p.sash ? 0.327 : 0.154;
  const side = p.sash ? -1 : 1;
  const profile = [-1, -0.89, -0.8, -0.35, 0, 0.35, 0.8, 0.89, 1];
  for (const face of [1, -1]) {
    g.strip(
      12,
      profile.length * 2,
      (j, _, k) => {
        const i = k < 9 ? k : 17 - k;
        const [y, w, r] = rows[j];
        const origin = side * (y - 1151) * 0.00235;
        const s = origin + width * profile[i];
        const a = face === 1 ? s : Math.PI - s;
        const f = 1 + 0.026 * sin(a * 8 + 0.28 * j) * (p.mail ? 0.61 : 1);
        const layer = k < 9 ? 1.074 : 0.987;
        const x = w * sin(a) * p.scale * layer * f;
        const z = p.depth(y) + r * cos(a) * p.scale * layer * f;
        const h = j === 11 ? 1422 : y;
        return g.point(x, h, z, colors[i], p.spine(h));
      },
      face < 0,
    );
  }
  finish(p.sash ? 'cloth' : 'leather');
}

export function coat(g, p, finish) {
  const y = p.waist,
    h = p.shoulder,
    d = p.scale,
    c = p.shirt;
  const rows = [
    [y - 34, 179, 128, c],
    [y + 25, 179, 126, c],
    [967, 174, 124, c],
    [1012, 181, 127, c],
    [1089, 178, 126, c],
    [1192, 193, 138, c],
    [1261, 208, 144, c],
    [1305, 214, 142, c],
    [1341, 209, 135, c],
    [h, 205, 123, c],
    [1410, 162, 105, c],
    [1428, 115, 92, slate],
    [1441, 86, 82, team],
    [1454, 77, 73, trim],
    [1461, 71, 69, slate],
    [1461, 58, 52, c],
  ];
  g.strip(rows.length, 24, (j, t) => {
    const [y, w, r, color] = rows[j];
    const f = 1 + 0.026 * sin(t * 8 + 0.28 * j) * (p.mail ? 0.61 : 1);
    const front = max(0, cos(t));
    const height = y - (j > 10 ? 24 * front ** 2 : 0);
    const tint = j < 11 && p.mail ? 0.927 + 0.103 * cos(12 * t + Math.PI * j) : 1;
    return g.point(w * sin(t) * f * d, height, p.depth(y) + r * cos(t) * f * d, color, p.spine(height), tint);
  });
  finish(p.mail ? 'metal' : p.sash ? 'cloth' : 'leather');
  if (!p.fur) baldric(g, p, finish, rows);
  const low = p.fur ? 631 : p.mail ? 594 : p.sash ? 519 : 642;
  const rows2 = [
    [low, 242, 188, slate],
    [low + 11, 241, 189, trim],
    [low + 26, 241, 187, team],
    [low + 40, 238, 186, slate],
    [low + 61, 231, 180, team],
    [773, 219, 160, team],
    [818, 206, 148, team],
    [888, 176, 123, slate],
  ];
  g.strip(rows2.length, p.sash ? 48 : 32, (j, a, k) => {
    const [y, w, r, c] = rows2[j],
      x = sin(a),
      z = cos(a);
    const m = min(1, max(0, (882 - y) / 157)),
      f = 1 + 0.038 * m * cos(9 * a + j * 0.048);
    const leg = x > 0 ? 'LeftUpLeg' : 'RightUpLeg';
    const fold = pow(abs(sin(2 * a)), 1.5);
    const tartan = k % 6 === 0 ? 0xce9950 : k % 3 === 1 ? slate : j === 2 || j === 4 ? 0x295551 : c;
    return g.point(
      w * x * f * d,
      y + m * (4 * sin(5 * a) - 8 * fold),
      p.depth(y) + r * z * f * d,
      p.sash ? tartan : c,
      ['Hips', leg, m * min(1, abs(x) * 2.78)],
    );
  });
  finish('cloth');
}
