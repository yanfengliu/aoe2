import { box, beam, fit, flag, group, light, stone, timber } from './joinery.mjs';
import { masonry } from './masonry.mjs';
import { plaza, steps } from './council.mjs';
import { clay, jade, medallion, opening } from './carvedJamb.mjs';
import { drape } from './drape.mjs';
import { recipe } from './studio.mjs';

// Low raking sunlight should catch the stepped stonework on all four
// sides, even when the front stair is nearly edge on.
function courses(g) {
  for (const [i, [a, b, y]] of [
    [1.347, 1.237, 0.136],
    [1.095, 1.006, 0.55],
    [0.844, 0.775, 0.978],
    [0.613, 0.563, 1.405],
  ].entries()) {
    for (let j = 0; j < 4; j++) {
      const side = group(g, 0, 0, -0.257, (j * Math.PI) / 2);
      const x = j % 2 ? b : a,
        z = j % 2 ? a : b;
      masonry(side, x * 2, z, y, 0.347, Math.ceil(x * 10), 4);
      box(side, i % 2 ? 0x984d34 : 0x884432, 0, y + 0.352, z + 0.012, x * 2 + 0.038, 0.024, 0.042);
      const span = x * 2 + 0.027,
        n = Math.ceil(span / 0.271);
      for (let k = 0; k < n; k++) {
        const at = span * ((k + 0.5) / n - 0.5);
        box(side, k % 3 ? 0xb59570 : 0xcdad80, at, y + 0.389, z + 0.032, span / n - 0.009, 0.044, 0.056);
      }
    }
  }
}

function stair(g) {
  const count = 31;
  const run = 1.316 / count;
  // Leave a tread clear of the pitched curb at the foot. The final
  // step shares the existing stone landing above the last terrace.
  for (let i = 0; i < count; i++) {
    const y = 1.833 * (1 - i / count);
    const z = 0.328 + (i + 0.5) * run;
    box(g, i % 2 ? 0xc6b99a : 0xb6a382, 0, y * 0.5, z, 0.711, y, run + 0.002);
    box(g, i % 3 ? 0x927859 : 0x856c54, 0, y - 0.036, z + run * 0.5, 0.675, 0.014, 0.006);
  }
  for (const s of [-1, 1]) {
    const x = s * 0.42;
    timber(g, 0xb38963, [x, 0.233, 1.584], [x, 1.893, 0.335], 0.183, 0.145);
    timber(g, jade, [x, 0.28, 1.632], [x, 1.991, 0.378], 0.131, 0.095);
    box(g, clay, x, 0.183, 1.506, 0.216, 0.366, 0.224);
    box(g, light, x, 0.381, 1.507, 0.249, 0.051, 0.264);
    medallion(g, x, 0.211, 1.619, 0.083);
  }
  box(g, stone, 0, 0.073, 1.143, 1.155, 0.146, 0.759);
}
function lodge(g, s) {
  const wing = group(g, s * 1.009, 0, 0.936);
  box(wing, 0xc1a98b, 0, 0.463, 0, 0.86, 0.738, 0.579);
  box(wing, 0xa68469, 0, 0.085, 0.059, 0.981, 0.17, 0.727);
  box(wing, clay, 0, 0.824, 0.012, 0.934, 0.076, 0.596);
  box(wing, light, 0, 0.887, 0.013, 0.977, 0.074, 0.663);
  box(wing, jade, 0, 0.954, 0, 0.819, 0.085, 0.521);
  opening(wing, 0, 0.174, 0.287, 0.549, 0.303);
  steps(wing, 0, 0.411, 0.529, 0.169, 3, 0.074);
  const wall = group(wing, s * 0.43, 0, 0, (s * Math.PI) / 2);
  masonry(wall, 0.536, 0.001, 0.173, 0.605, 4, 6);
}
function shrine(g) {
  const top = group(g, 0, 1.833, -0.329);
  box(top, 0xcead83, 0, 0.376, 0, 1.086, 0.752, 0.846);
  box(top, jade, 0, 0.711, 0, 1.162, 0.115, 0.9);
  box(top, light, 0, 0.79, 0, 1.263, 0.079, 0.937);
  for (let i = 0; i < 4; i++) {
    const wall = group(top, 0, 0, 0, (i * Math.PI) / 2);
    const z = i % 2 ? 0.543 : 0.423,
      x = i % 2 ? 0.413 : 0.531;
    if (i > 0) {
      masonry(wall, x * 2, z, 0.007, 0.632, 6, 6);
      medallion(wall, 0, 0.35, z + 0.047, 0.147);
    }
    for (let j = -3; j <= 3; j++) {
      box(wall, j % 2 ? 0xf4c06a : 0xcc8744, j * x * 0.271, 0.702, z + 0.038, 0.071, 0.074, 0.013).rotation.z =
        Math.PI / 4;
    }
  }
  opening(top, 0, 0.007, 0.419, 0.561, 0.373);
  const crown = group(top, 0, 0.821, -0.174);
  box(crown, clay, 0, 0.119, 0, 1.131, 0.242, 0.239);
  for (const s of [-1, 1]) {
    box(crown, stone, s * 0.418, 0.188, 0, 0.237, 0.304, 0.216);
    box(crown, jade, s * 0.413, 0.183, 0.111, 0.166, 0.205, 0.059);
  }
  box(crown, light, 0, 0.206, 0, 0.575, 0.414, 0.283);
  medallion(crown, 0, 0.21, 0.149, 0.162);
  flag(top, 0, 1.161, -0.159, 0.96);
}

export function templeHall() {
  const { root, hall } = plaza();
  const kit = recipe('mayan-stepped-pyramid');
  fit(hall, kit, 0, -0.225, 3.055, 2.871, 2.867);
  const base = kit.getObjectByName('MayanPyramid');
  if (!base || base.children[9]?.material?.name !== 'Aged limestone') throw Error('Unexpected pyramid stair');
  base.remove(base.children[0], ...base.children.slice(9));
  box(hall, 0xaa9574, 0, 0.067, -0.257, 3.055, 0.134, 2.823);
  courses(hall);
  stair(hall);
  shrine(hall);
  for (const s of [-1, 1]) {
    lodge(hall, s);
    box(hall, beam, s * 0.882, 1.461, 0.769, 0.109, 0.106, 0.855);
    box(hall, clay, s * 0.882, 1.197, 0.54, 0.139, 0.616, 0.175);
    drape(hall, 0.882 * s, 1.47, 1.174, 0.345, 0.456);
  }
  return root;
}
