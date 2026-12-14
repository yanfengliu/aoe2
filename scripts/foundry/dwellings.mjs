// Second frontages for dense streets. Use the same timber, ridge lines
// and cloth as each local building set. Keep the occupied lot under 2x2.
import { masonry, stack } from './masonry.mjs';
import { panel } from './windows.mjs';
import { tiledGable, clay } from './tiles.mjs';
import { recipe } from './studio.mjs';
import {
  barrel,
  beam,
  box,
  brass,
  cream,
  fit,
  flag,
  group,
  light,
  oak,
  round,
  stone,
  team,
  timber,
  wood,
} from './joinery.mjs';

function canopy(g, x, y, z, width, depth, color) {
  for (let i = 0; i < 5; i++) {
    const left = x + ((i - 2) * width) / 5;
    const dye = i % 2 ? cream : color;
    const panel = box(g, dye, left, y, z, width / 5, 0.042, depth);
    panel.rotation.x = 0.245;
    box(g, dye, left, y - depth * 0.118 - 0.045, z + depth * 0.483, width / 5, 0.102, 0.025);
  }
  for (const sign of [-1, 1]) {
    const xPost = x + sign * width * 0.423;
    const h = y - depth * 0.11;
    round(g, beam, xPost, h / 2, z + depth * 0.4, 0.023, h, 0.026, 6);
    timber(g, oak, [xPost, h - 0.2, z + depth * 0.4], [xPost, y, z], 0.027);
  }
}

// The two source cottages have different pitches. Stagger the roof
// courses and cap each gable along its sloping edge.
function shingles(g, ridge, top, z, run, drop, depth, colors) {
  const deck = group(g, ridge, top - drop + 0.013, z);
  tiledGable(deck, run * 2, depth, drop, colors, 0.127);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const at = z + end * (depth / 2 + 0.008);
      timber(g, beam, [ridge, top + 0.041, at], [ridge + run * side, top - drop + 0.012, at], 0.058);
    }
  }
}

// Keep team dye on the awning, flags and sign. The kit also uses
// its trim swatches on the chimney pots, underlay and window glass.
export function frontage(id) {
  const source = recipe(id);
  const paint = {
    0x3e878e: 0x42575a,
    0x8f4232: 0x693f2c,
    0x2d3336: 0x654631,
    0xf3efdb: 0xa87b51,
    0x4a6b5d: 0x5b4936,
  };
  source.traverse((m) => {
    if (!m.material) return;
    const swatch = m.material.color.getHex();
    const pigment = paint[swatch];
    if (pigment !== undefined) {
      m.material = m.material.clone();
      m.material.color.setHex(pigment);
    }
  });
  return source;
}

export function boards(g, x, y, z, w, h, tint) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const u = x + ((i + 0.5) / n - 0.5) * w;
    box(g, i % 2 ? tint : 0x694631, u, y, z, w / n - 0.002, h, 0.015);
  }
  for (const s of [-1, 1]) {
    box(g, 0x443f39, x + 0.083 * w, y + s * h * 0.35, z + 0.013, 0.785 * w, 0.019, 0.013);
    round(g, 0x443f39, x + 0.465 * w, y + s * h * 0.35, z + 0.016, 0.013, 0.059, 0.011, 6);
  }
  round(g, brass, x - 0.359 * w, y - 0.013, z + 0.019, 0.014, 0.035, 0.017, 7).rotation.x = Math.PI / 2;
}

function cabinDetails(g) {
  const c = group(g, -0.715, 1.022, -0.365);
  c.scale.set(1.16, 0.835, 1.424);
  stack(c, 0, 0, 0);
  // The cabin kit already has a backing under the exposed stone courses.
  for (const sign of [-1, 1]) {
    const base = group(g, 0.041, 0, -0.177, (sign * Math.PI) / 2);
    masonry(base, 1.418, 0.891, 0, 0.136, 8, 2);
    const end = group(g, 0.041, 0, -0.177, sign > 0 ? 0 : Math.PI);
    masonry(end, 1.765, 0.719, 0, 0.136, 10, 2);
    const wall = group(g, -0.089, 0, -0.177, sign > 0 ? 0 : Math.PI);
    panel(wall, 0, 1.066, sign > 0 ? 0.634 : 0.611, 0.191, 0.234);
  }
  boards(g, -0.293, 0.424, 0.27, 0.335, 0.548, 0x845433);
  box(g, 0x513321, 0.207, 0.368, 0.263, 0.373, 0.029, 0.099);
  box(g, 0x513321, 0.207, 0.684, 0.249, 0.366, 0.036, 0.084);
}

function manorDetails(g) {
  const hearth = group(g, -0.498, 1.351, -0.504);
  hearth.scale.set(0.91, 0.689, 1.14);
  stack(hearth, 0, 0, 0);
  for (const sign of [-1, 1]) {
    const end = group(g, 0.03, 0, -0.201, (sign * Math.PI) / 2);
    masonry(end, 1.111, 0.583, 0.106, 0.527, 8, 6);
    for (const x of [-0.397, 0.022, 0.439]) {
      panel(end, x, 0.946, 0.657, 0.18, 0.248);
    }
    panel(end, -sign * 0.117, 0.394, 0.593, 0.213, 0.237);
    const back = group(g, 0.03, 0, -0.202, sign > 0 ? 0 : Math.PI);
    masonry(back, 1.166, 0.563, 0.106, 0.526, 8, 6);
    if (sign < 0) {
      for (const x of [-0.397, 0.397]) {
        panel(back, x, 0.928, 0.616, 0.193, 0.222);
        panel(back, x, 0.375, 0.573, 0.201, 0.194);
      }
      box(back, beam, 0, 1.194, 0.631, 1.367, 0.049, 0.044);
      for (const side of [-1, 1]) {
        timber(back, beam, [side * 0.672, 1.192, 0.631], [0, 1.666, 0.631], 0.049);
        timber(back, beam, [side * 0.173, 0.712, 0.635], [0, 1.124, 0.635], 0.033);
      }
      box(back, beam, 0, 1.178, 0.632, 0.041, 0.992, 0.044);
    }
  }
  box(g, beam, 0.234, 0.086, 0.438, 0.345, 0.054, 0.176);
  boards(g, 0.234, 0.36, 0.426, 0.259, 0.501, 0x7c4c2a);
  panel(g, 0.03, 1.397, 0.478, 0.163, 0.212);
  box(g, 0x714431, 0.032, 1.777, -0.17, 0.152, 0.074, 1.598);
  for (let i = -5; i <= 5; i++) {
    box(g, 0x81513d, 0.032, 1.848, i * 0.147 - 0.17, 0.153, 0.036, 0.025);
  }
}

export function cottages() {
  const croft = group();
  const cabin = frontage('nordic-timber-cabin');
  fit(croft, cabin, -0.027, -0.127, 1.912, 1.529, 1.591);
  const cap = cabin.getObjectByName('TimberCabin')?.children[35];
  if (cap?.material?.name !== 'Graphite chassis') throw new Error('Unexpected cabin chimney');
  cap.removeFromParent();
  shingles(
    croft,
    -0.089,
    1.503,
    -0.164,
    0.891,
    0.641,
    1.419,
    [0xa86739, 0xb47643, 0xb07b48, 0xb36e3b, 0xc48651, 0x8c542d, 0xbc804d, 0x986034],
  );
  box(croft, 0xb0613b, -0.085, 1.517, -0.166, 0.124, 0.092, 1.507);
  flag(croft, -0.081, 1.531, 0.483, 0.498);
  // The small covered porch faces the player. A woodpile and planter
  // tell this entrance apart from the thatched single-room cottage.
  canopy(croft, -0.142, 0.84, 0.657, 0.994, 0.469, team);
  fit(croft, recipe('hydrangea-planter-trough'), 0.629, 0.729, 0.478, 0.223, 0.327);
  barrel(croft, -0.772, 0, 0.611, 0.319);

  const gable = group();
  const house = frontage('english-tudor-tavern');
  fit(gable, house, 0.069, -0.165, 1.734, 1.529, 1.937);
  const pot = house.getObjectByName('TudorTavern')?.children[26];
  if (pot?.material?.name !== 'Trim paint') throw new Error('Unexpected gable chimney');
  pot.removeFromParent();
  shingles(gable, 0.031, 1.744, -0.17, 0.833, 0.515, 1.474, clay);
  box(gable, team, 0.032, 1.81, -0.17, 0.144, 0.076, 1.609);
  fit(gable, recipe('roofed-village-well'), -0.703, 0.621, 0.576, 0.556, 0.803);
  flag(gable, -0.791, 0.669, 0.603, 0.705);
  fit(gable, recipe('cedar-raised-garden-bed'), 0.652, 0.738, 0.493, 0.252, 0.271);
  for (let i = 0; i < 3; i++) {
    box(gable, i % 2 ? light : stone, 0.218, 0.014 * (3 - i), 0.612 + i * 0.136, 0.362, 0.028 * (3 - i), 0.132);
  }
  cabinDetails(croft);
  manorDetails(gable);
  return { croft, gable };
}
