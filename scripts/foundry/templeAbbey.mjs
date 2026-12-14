import { box, brass, fit, group, light, stone, timber } from './joinery.mjs';
import { masonry, paving } from './masonry.mjs';
import { recipe } from './studio.mjs';
import { clay, jade, medallion, opening } from './carvedJamb.mjs';
import { drape } from './drape.mjs';
import { markSurface } from './finishes.mjs';

const ledge = 0xcbad82,
  ink = 0x653526;
function courses(g) {
  const courses = group(g, 0, 0, -0.264);
  box(courses, stone, 0, 0.087, 0, 3.137, 0.174, 2.729);
  for (const [x, z, y] of [
    [1.454, 1.287, 0.154],
    [1.183, 1.046, 0.687],
    [0.911, 0.806, 1.222],
    [0.662, 0.586, 1.755],
  ]) {
    for (let i = 0; i < 4; i++) {
      const face = group(courses, 0, 0, 0, (i * Math.PI) / 2);
      const a = i % 2 ? z : x,
        b = i % 2 ? x : z;
      masonry(face, a * 2, b + 0.002, y, 0.441, Math.round(a * 8), 4);
      box(face, 0x874333, 0, y + 0.451, b + 0.007, a * 2 + 0.073, 0.047, 0.082);
      const n = Math.ceil((a * 2) / 0.267);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n - 0.5;
        box(
          face,
          k % 3 ? ledge : 0xb09672,
          u * (2 * a + 0.061),
          y + 0.491,
          b + 0.023,
          (a * 2 + 0.061) / n - 0.009,
          0.049,
          0.056,
        );
      }
    }
  }
  markSurface(courses, 'stone');
}
function stair(g) {
  // Join each landing along the centreline, with flared outer edges
  // meeting the carved stone stringers. Keep the original pyramid core.
  const count = 26,
    run = 1.383 / count;
  for (let j = 0; j < count; j++) {
    const z = 0.337 + (j + 0.5) * run,
      h = 2.285 * (1 - j / count);
    box(g, j % 2 ? 0xcda981 : 0xb9a080, 0, h * 0.5, z, 0.691 + 0.005 * j, h, run + 0.002);
    box(g, 0x896c50, 0, h - 0.04, z + run * 0.5, 0.63 + 0.005 * j, 0.022, 0.006);
  }
  for (const s of [-1, 1]) {
    timber(g, stone, [s * 0.501, 0.081, 1.662], [s * 0.421, 2.342, 0.316], 0.181, 0.162);
    timber(g, clay, [s * 0.501, 0.158, 1.732], [s * 0.421, 2.413, 0.376], 0.133, 0.084);
    box(g, ink, s * 0.522, 0.194, 1.555, 0.197, 0.382, 0.328);
    box(g, ledge, s * 0.517, 0.373, 1.566, 0.244, 0.079, 0.375);
    medallion(g, s * 0.525, 0.198, 1.727, 0.093);
    const stele = group(g, s * 1.154, 0, 1.175);
    box(stele, stone, 0, 0.112, 0, 0.519, 0.224, 0.416);
    box(stele, jade, 0, 0.773, 0, 0.364, 1.16, 0.282);
    for (const y of [0.287, 1.246]) box(stele, clay, 0, y, 0, 0.426, 0.121, 0.347);
    box(stele, light, 0, 1.348, 0, 0.508, 0.102, 0.391);
    drape(stele, 0, 1.236, 0.178, 0.335, 0.926);
  }
}

function sanctuary(g) {
  const top = group(g, 0, 2.284, -0.261);
  box(top, 0xc2a881, 0, 0.506, 0, 1.233, 1.023, 1.014);
  for (let k = 0; k < 4; k++) {
    const wall = group(top, 0, 0, 0, (k * Math.PI) / 2);
    const w = k % 2 ? 0.506 : 0.615,
      d = k % 2 ? 0.617 : 0.507;
    if (k === 0) opening(wall, 0, 0.006, d, 0.873, 0.5);
    else {
      masonry(wall, w * 2, d + 0.005, 0.018, 0.931, 5, 8);
      box(wall, jade, 0, 0.53, d + 0.035, 0.549, 0.647, 0.06);
      medallion(wall, 0, 0.516, d + 0.072, 0.209);
    }
    for (const s of [-1, 1]) {
      box(wall, clay, s * (w - 0.06), 0.49, d + 0.011, 0.119, 0.987, 0.047);
      for (let i = 0; i < 5; i++)
        box(
          wall,
          i % 2 ? 0xdcb568 : brass,
          s * (w - 0.06),
          0.133 + i * 0.181,
          d + 0.044,
          0.08,
          0.081,
          0.028,
        ).rotation.z = 0.785;
    }
  }
  box(top, clay, 0, 1.027, 0, 1.45, 0.124, 1.19);
  box(top, light, 0, 1.131, 0, 1.581, 0.11, 1.284);
  box(top, jade, 0, 1.219, 0, 1.329, 0.094, 1.119);
  const crest = group(top, 0, 1.244, -0.117);
  for (let i = -2; i <= 2; i++) {
    box(crest, 0xb28c63, i * 0.257, 0.285, 0, 0.136, 0.571, 0.191);
    box(crest, jade, i * 0.257, 0.294, 0.098, 0.067, 0.351, 0.033);
  }
  box(crest, stone, 0, 0.546, 0, 1.25, 0.112, 0.254);
  box(crest, clay, 0, 0.616, 0, 1.321, 0.061, 0.276);
}
export function templeAbbey() {
  const root = group();
  const rise = paving(root, 3.917, 3.897);
  const g = group(root, 0, rise, 0);
  const kit = recipe('mayan-stepped-pyramid');
  fit(g, kit, 0, -0.231, 3.298, 2.983, 3.572);
  const tiers = kit.getObjectByName('MayanPyramid');
  if (tiers?.children[9]?.material?.name !== 'Aged limestone') throw Error('Unexpected temple stair');
  tiers.remove(tiers.children[0], ...tiers.children.slice(9));
  markSurface(tiers, 'stone');
  courses(g);
  stair(g);
  sanctuary(g);
  return root;
}
