import { beam, box, fit, group, oak, timber, wood } from './joinery.mjs';
import { tiledGable } from './tiles.mjs';
import { recipe } from './studio.mjs';

const iron = 0x443f39;
export const planks = [0x7f4f32, 0x855031, 0x805439, 0x965d38, 0x99603f, 0x785034];
export const blocks = [0x7e786d, 0x9a8d7e, 0x837b70, 0x8c8177, 0x736e67];

// Cut each end board to sit under the gable. Stop the infill short
// of the peak to vent the roof through louvres on both end walls.
export function loft(parent, width, depth, eave, rise, palette, gauge = 0.126) {
  const attic = group(parent, 0, eave, 0);
  const run = width / 2,
    length = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  tiledGable(attic, width, depth, rise, palette, gauge);
  const rafters = Math.ceil(depth / 0.249);
  for (const side of [-1, 1]) {
    const fall = group(attic, run * side * 0.5, rise * 0.5, 0);
    fall.rotation.z = -side * pitch;
    box(fall, beam, 0, -0.035, 0, length + 0.023, 0.056, depth);
    for (let i = 0; i <= rafters; i++) {
      const z = (i / rafters - 0.5) * (depth - 0.118);
      box(fall, wood, 0, -0.075, z, length + 0.007, 0.049, 0.05);
    }
    for (const end of [-1, 1]) {
      box(fall, oak, 0, -0.008, end * (depth * 0.5 + 0.006), length + 0.056, 0.078, 0.053);
    }
    const front = side * (depth * 0.5 - 0.13);
    const face = group(attic, 0, 0, front, side > 0 ? 0 : Math.PI);
    box(face, beam, 0, -0.055, 0, width * 0.941, 0.114, 0.114);
    const n = Math.max(3, Math.ceil(run / 0.128)),
      step = run / n;
    for (let i = 1 - n; i < n; i++) {
      const y = rise * (1 - (Math.abs(i) * step) / run) - 0.039;
      if (y < 0.025) continue;
      const h = Math.min(y, rise * 0.6);
      box(face, planks[(n + i) % planks.length], step * i, h * 0.5 - 0.021, 0, step - 0.004, h + 0.04, 0.048);
    }
    for (let i = 0; i < 4; i++) {
      const v = 0.591 + 0.083 * i;
      box(face, wood, 0, v * rise, 0, width * (0.946 - v), 0.034, 0.054).rotation.x = 0.551;
    }
    for (const s of [-1, 1]) {
      box(face, beam, 0.291 * run * s, rise * 0.282, 0.028, 0.048, rise * 0.61, 0.046);
      timber(face, beam, [s * run * 0.661, 0, 0.033], [s * run * 0.284, rise * 0.493, 0.033], 0.047);
    }
    box(attic, beam, side * (run - 0.149), -0.089, 0, 0.105, 0.124, depth - 0.029);
  }
}

export function upright(g, x, z, top, across = 1, along = 1) {
  box(g, blocks[3], x, 0.145, z, 0.149, 0.144, 0.15);
  box(g, wood, x, (top + 0.217) / 2, z, 0.109, top - 0.217, 0.104);
  for (const y of [0.244, top - 0.18]) box(g, iron, x, y, z, 0.12, 0.052, 0.116);
  if (across) timber(g, beam, [x, top - 0.362, z], [x + 0.317 * across, top - 0.05, z], 0.062, 0.067);
  if (along) timber(g, wood, [x, top - 0.341, z], [x, top - 0.073, z + 0.267 * along], 0.062, 0.061);
}

export function lantern(g, x, y, z) {
  const lamp = recipe('lantern-signpost').getObjectByName('HangingLantern');
  if (!lamp || lamp.children.length !== 9) throw Error('Missing lamp from lantern-signpost');
  // Only the neutral glass and frame are needed, without the marker inside.
  const core = lamp.children.find((p) => p.material?.color.getHex() === 0x3e878e);
  if (!core) throw Error('Missing marker');
  lamp.remove(core);
  fit(g, lamp, x, z, 0.153, 0.153, 0.261, y - 0.25);
}

export function planking(g, x, z, width, top, turn = 0, bottom = 0.286) {
  const wall = group(g, x, bottom, z, turn);
  const n = Math.ceil(width / 0.145);
  const w = width / n;
  for (let i = 0; i < n; i++) {
    box(wall, planks[(i * 5) % 6], (i - (n - 1) * 0.5) * w, (top - bottom) * 0.5, 0, w - 0.004, top - bottom, 0.054);
  }
  for (const y of [0, top - bottom]) box(wall, beam, 0, y, 0, width + 0.053, 0.078, 0.095);
}

export function wall(g, x, z, width, rows, columns, turn = 0) {
  const base = group(g, x, 0.073, z, turn);
  for (let i = 0; i < rows; i++) {
    const shift = (i % 2) * 0.5;
    const pitch = width / columns;
    for (let j = 0; j < columns + shift; j++) {
      const a = Math.max(0, j - shift),
        b = Math.min(columns, j + 1 - shift);
      const material = blocks[(i * 3 + j * 7) % 5];
      box(
        base,
        material,
        (a + b - columns) * 0.5 * pitch,
        (i + 0.5) * 0.125,
        0,
        (b - a) * pitch - 0.005,
        0.121,
        0.131 + 0.013 * Math.sin(i * 49 + j * 7),
      );
    }
  }
}
