import { tailored } from './cut.mjs';
import { armPattern } from './regaliaLimbs.mjs';
import { team, trim, slate } from './joinery.mjs';
import { sash, fastenings, keepsakes } from './pilgrimTrim.mjs';
const { sin, cos, abs, min, max } = Math;
const wool = 0x75503a,
  sand = 0xb48955,
  ivory = 0xe5d8b8,
  shade = 0x473127,
  tawny = 0x996236,
  flax = 0xc29b67,
  ochre = 0xb07637;
const clamp = (t) => max(0, min(1, t));

function robe(g, p, finish) {
  const c = p.riding ? ivory : wool;
  const rows = [
    [p.riding ? 724 : 803, 205, 151, c],
    [p.riding ? 758 : 836, 204, 146, c],
    [p.waist - 32, 181, 140, c],
    [p.waist + 20, 173, 125, shade],
    [p.waist + 47, 184, 132, c],
    [p.waist + 71, 193, 136, c],
    [1101, 186, 135, c],
    [1232, 202, 146, c],
    [1299, 209, 138, c],
    [p.shoulder, 201, 129, c],
    [p.shoulder + 30, 168, 116, c],
    [p.shoulder + 52, 98, 101, sand],
    [p.shoulder + 71, 77, 78, sand],
  ];
  g.strip(rows.length, 30, (i, t) => {
    const [y, w, d, h] = rows[i];
    const fold = sin(9 * t - 0.37 * i) + sin(t * 5 + 0.04 * i);
    return g.point(
      (w + fold * 4) * sin(t),
      y + 6 * sin(4 * t - 1.5 * i),
      p.depth(y) + (d + fold * 4) * cos(t),
      h,
      p.spine(y),
      0.95 + 0.067 * fold,
    );
  });
  const cowl = [
    [1295, 184, 141, shadow(p)],
    [1307, 202, 145, p.riding ? sand : ochre],
    [1319, 208, 152, c],
    [1353, 216, 145, c],
    [1378, 189, 129, p.riding ? team : sand],
    [1396, 164, 128, c],
    [1415, 131, 115, p.riding ? slate : shade],
    [1434, 125, 110, p.riding ? team : flax],
    [1451, 107, 102, p.riding ? team : sand],
    [1456, 73, 78, p.riding ? slate : tawny],
  ];
  g.strip(cowl.length, 28, (i, t) => {
    const [y, w, r, h] = cowl[i],
      f = sin(6 * t - 0.32 * i);
    return g.point(
      (w + 5 * f) * sin(t),
      y - (1 - i / 11) * (16 * cos(t * 2) + 26 * max(0, cos(t)) ** 4) + 5 * sin(2 * t + 0.6 * i),
      p.depth(y) + (r + 5 * f) * cos(t),
      h,
      'Spine2',
      0.95 + 0.09 * f,
    );
  });
  finish('cloth');
}
const shadow = (p) => (p.riding ? slate : shade);

function sleeves(g, p, side, finish) {
  const { sleeve } = armPattern(g, p, side);
  const hi = p.riding ? ivory : 0x966445,
    c = p.riding ? ivory : wool;
  sleeve([
    [-0.348, 0, 0, c],
    [-0.265, 54, 55, c],
    [-0.184, 77, 88, c],
    [-0.014, 94, 93, hi],
    [0.186, 97, 91, c, 8],
    [0.339, 82, 85, c, 11],
    [0.516, 79, 84, hi, 11],
    [0.575, 84, 86, c, 14],
    [0.611, 78, 80, c, 14],
    [0.781, 74, 74, c, 9],
    [0.844, 87, 78, c, 8],
    [0.912, 74, 68, hi],
    [0.981, 69, 66, c],
    [1.043, 75, 71, c],
    [1.218, 67, 68, c],
    [1.364, 71, 71, c],
    [1.455, 79, 75, hi, 7],
    [1.647, 89, 82, c, 14],
    [1.683, 90, 84, slate, 15],
    [1.709, 92, 85, team, 15],
    [1.788, 91, 84, team, 15],
    [1.806, 89, 83, trim, 15],
    [1.828, 88, 83, flax, 16],
    [1.834, 75, 71, shade, 16],
    [1.762, 58, 53, shade, 9],
    [1.702, 22, 23, shade],
  ]);
  sleeve([
    [1.579, 36, 38, c],
    [1.775, 40, 37, sand],
    [1.828, 42, 39, flax],
    [1.926, 35, 35, c],
    [1.979, 32, 34, shade],
    [2.01, 20, 22, shade],
  ]);
  finish('cloth');
}

function hipSkirt(g, p, side, finish) {
  const lower = side + 'Leg',
    upper = side + 'UpLeg';
  const a = p.pose(side + 'Foot'),
    b = p.pose(lower),
    c = p.pose(upper);
  const rows = [
    [112, 42, 41, shade],
    [161, 51, 50, wool],
    [219, 63, 62, wool],
    [226, 71, 68, shade],
    [238, 78, 74, flax],
    [253, 75, 72, sand],
    [272, 76, 73, ivory],
    [312, 83, 74, ivory],
    [319, 78, 74, sand],
    [342, 82, 76, ivory],
    [438, 86, 82, ivory],
    [487, 84, 83, ivory],
    [562, 81, 91, ivory],
    [711, 105, 115, ivory],
    [817, 101, 115, ivory],
    [896, 91, 101, ivory],
  ];
  g.strip(rows.length, 16, (i, t) => {
    const [y, w, d, h] = rows[i];
    const low = y < b.y ? a : b,
      high = y < b.y ? b : c,
      u = (y - low.y) / (high.y - low.y);
    const weight = clamp((y - b.y + 72) / 144);
    const x = low.x + (high.x - low.x) * u,
      z = low.z + (high.z - low.z) * u;
    const f = cos(5 * t + 0.31 * i);
    return g.point(
      x + (w + 5 * f) * sin(t),
      y + 3.4 * f,
      z + (d + 6 * f) * cos(t),
      h,
      [lower, upper, weight],
      0.94 + 0.065 * f,
    );
  });
  finish('cloth');
}

function hemBind(t, y) {
  const side = sin(t) < 0 ? 'R' : 'L',
    r = cos(t),
    near = r > 0 ? 'Front' : 'Rear';
  if (y >= 816) return y >= 902 ? 'Hips' : ['Hips', near + side, (902 - y) / 108];
  const tail = y < 490 ? 'Hem' : '';
  if (abs(r) > 0.57) return [near + 'R' + tail, near + 'L' + tail, clamp(0.5 + 0.71 * sin(t))];
  return ['Rear' + side + tail, 'Front' + side + tail, clamp(0.5 + 0.897 * r)];
}

function habit(g, p, finish) {
  const rows = [
    [229, 245, 186, shade],
    [202, 254, 199, shade],
    [189, 265, 207, shade],
    [192, 276, 215, tawny],
    [202, 276, 215, flax],
    [211, 276, 215, wool],
    [242, 270, 207, shade],
    [262, 268, 204, wool],
    [307, 264, 204, wool],
    [421, 244, 188, wool],
    [467, 242, 185, wool],
    [516, 239, 185, wool],
    [542, 235, 179, wool],
    [639, 229, 173, wool],
    [761, 226, 161, wool],
    [821, 213, 156, wool],
    [898, 196, 148, wool],
    [960, 175, 131, shade],
  ];
  g.strip(rows.length, 40, (i, t) => {
    const [y, w, d, c] = rows[i];
    const f = cos(t * 10 + 0.0006 * y) + 0.45 * sin(t * 6 - 1.3);
    const a = 7 + clamp((899 - y) / 455) * 8;
    return g.point(
      (w + f * a) * sin(t),
      y + f * 5 + clamp((516 - y) / 267) * (10 * sin(3 * t + 0.82) + 16 * abs(cos(t)) ** 4),
      (d + f * a) * cos(t),
      c,
      hemBind(t, y),
      0.91 + 0.119 * f,
    );
  });
  finish('cloth');
  // Separate linen gaiters disappear under the lower pleats.
  for (const side of ['Left', 'Right']) {
    const a = p.pose(side + 'Foot');
    g.tube(
      side + 'Leg',
      shade,
      [
        [a.x, 103, 0, 35],
        [a.x, 138, 0, 48, 45, side + 'Leg', tawny],
        [a.x, 156, 0, 48, 48, side + 'Leg', flax],
        [a.x, 232, 0, 54, 55, side + 'Leg', wool],
        [a.x, 333, 0, 59, 60, side + 'Leg', wool],
        [a.x, 396, 0, 41],
      ],
      12,
    );
  }
  finish('cloth');
}

export function vestments(id, bones) {
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = { ...cut, riding: id === 'monk' };
      for (const side of ['Left', 'Right']) {
        sleeves(g, p, side, finish);
        if (p.riding) hipSkirt(g, p, side, finish);
      }
      robe(g, p, finish);
      if (!p.riding) habit(g, p, finish);
      sash(g, p, finish);
      fastenings(g, p, finish);
      keepsakes(g, p, finish);
    },
    id === 'monk' ? 3980 : 3800,
  );
}
