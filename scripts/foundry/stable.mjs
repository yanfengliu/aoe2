import { Color } from 'three';
import { recipe, freeModel } from './studio.mjs';
import { beam, box, flag, fit, group, team, timber, wood } from './joinery.mjs';
import { fittings, yard } from './paddock.mjs';
import { tiledGable } from './tiles.mjs';
import { hanging } from './tracery.mjs';

// Keep the joined stalls and loft of the pinned Polyfork stable.
// Replace the ridged roof, ridge strip and old deck and bedding.
function openStalls(hall) {
  const mesh = hall.getObjectByName('open-stable-body');
  const geometry = mesh.geometry;
  const colors = geometry.getAttribute('color');
  const keep = [],
    color = new Color();
  const remove = new Set([0x8b8473, 0x68584a, 0xcea772, 0x764f35]);
  for (let i = 0; i < geometry.index.count; i += 3) {
    const a = geometry.index.getX(i);
    if (!remove.has(color.fromBufferAttribute(colors, a).getHex())) {
      keep.push(a, geometry.index.getX(i + 1), geometry.index.getX(i + 2));
    }
  }
  if (!keep.length || keep.length === geometry.index.count) throw new Error('Unexpected stable swatches');
  geometry.setIndex(keep);
}

function vents(g) {
  const barn = recipe('red-barn-hayloft').getObjectByName('RedBarn');
  const parts = barn.children.slice(28, 45);
  const vent = group(g, -0.789, 1.839, -0.379);
  vent.scale.setScalar(0.63);
  for (const piece of parts) {
    piece.position.y -= 2.38;
    vent.add(piece);
  }
  box(vent, team, 0, 0.262, 0, 0.593, 0.067, 0.593);
  flag(g, -0.789, 2.427, -0.379, 0.543);
}

function roofing(g) {
  const centre = -0.379;
  const eaves = 1.368,
    rise = 0.651,
    run = 1.016;
  const edge = 3.029;
  const roof = group(g, 0, eaves, centre, Math.PI / 2);
  for (const s of [-1, 1]) {
    const lining = box(
      roof,
      0x463127,
      s * run * 0.5,
      rise * 0.5 - 0.032,
      0,
      Math.hypot(run, rise) + 0.023,
      0.048,
      edge - 0.012,
    );
    lining.rotation.z = -s * Math.atan(rise / run);
    box(roof, beam, s * 1.003, -0.051, 0, 0.054, 0.109, edge);
    for (const end of [-1, 1]) {
      const z = end * 1.49;
      timber(roof, wood, [s * 1.028, -0.04, z], [0, rise - 0.028, z], 0.058, 0.083);
    }
  }
  tiledGable(roof, run * 2, edge, rise);
  vents(g);
}

export async function stable() {
  const g = yard(3.09, 2.887);
  const hall = await freeModel('open-stable-dbf2d5');
  fit(g, hall, 0, -0.379, 2.935, 1.993, 2.014, 0.066);
  openStalls(hall);
  roofing(g);
  for (const x of [-1.328, 1.328]) hanging(g, x, 1.264, 0.628, 0.292, 0.478);
  for (const side of [-1, 1]) {
    const wall = group(g, side * 1.447, 0, -0.383, (side * Math.PI) / 2);
    hanging(wall, 0, 1.269, 0.039, 0.316, 0.521);
    box(wall, beam, 0, 1.274, 0.016, 0.43, 0.052, 0.056);
    box(wall, beam, 0, 0.917, -0.022, 0.07, 0.715, 0.08);
    timber(wall, beam, [-0.756, 1.302, 0], [-0.306, 0.679, 0], 0.053);
    timber(wall, beam, [0.756, 1.302, 0], [0.306, 0.679, 0], 0.053);
    box(wall, wood, 0, 0.648, 0, 1.82, 0.064, 0.068);
  }
  const rear = group(g, 0, 0, -1.332, Math.PI);
  for (const x of [-1.368, 0, 1.368]) box(rear, beam, x, 0.701, 0, 0.074, 1.264, 0.074);
  box(rear, wood, 0, 0.194, 0, 2.851, 0.081, 0.079);
  box(rear, wood, 0, 1.248, 0, 2.84, 0.097, 0.076);
  box(rear, wood, -0.712, 0.831, 0, 0.657, 0.061, 0.127);
  timber(rear, beam, [0.036, 0.17, 0], [1.334, 1.232, 0], 0.057);
  timber(rear, wood, [-0.031, 0.208, 0], [-0.402, 0.844, 0], 0.058);
  timber(rear, wood, [-1.33, 0.208, 0], [-1.052, 0.844, 0], 0.058);
  box(rear, beam, 0, 0.092, 0, 2.847, 0.075, 0.072);
  for (const side of [-1, 1]) box(g, beam, side * 1.414, 0.092, -0.391, 0.082, 0.083, 1.922);
  fittings(g);
  return g;
}
