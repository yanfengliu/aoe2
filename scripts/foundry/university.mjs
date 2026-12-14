import { Box3, Vector3 } from 'three';
import { recipe } from './studio.mjs';
import { beam, box, brass, door, fit, group, panel, roof, round, stone, timber, wood } from './joinery.mjs';
import { hanging } from './tracery.mjs';
import { masonry } from './masonry.mjs';

// Seat the armillary sphere on the ridge. Keep the pierced rings of the
// studio sundial above a short drum that passes into the roof timbers.
function instrument(g) {
  const clock = recipe('brass-armillary-sundial', { quality: 'hd' });
  for (const name of ['StaticPrimary', 'StaticMatte', 'PlinthPlaque']) {
    clock.getObjectByName(name).removeFromParent();
  }
  // Use one scale on all axes so the equatorial ring stays round.
  const size = new Box3().setFromObject(clock, true).getSize(new Vector3());
  size.multiplyScalar(0.973 / size.y);
  const seat = group(g, 0, 2.877, -0.085);
  fit(seat, clock, 0, 0, size.x, size.z, 0.973, 0, -0.338);
  round(g, 0x726557, 0, 2.557, -0.085, 0.325, 0.554, 0.315, 12);
  for (const [h, r, d, tint] of [
    [2.741, 0.343, 0.053, 0xa99981],
    [2.798, 0.34, 0.086, stone],
    [2.85, 0.379, 0.062, 0x6f5238],
    [2.89, 0.383, 0.036, brass],
  ]) {
    round(g, tint, 0, h, -0.085, r, d, r, 12);
  }
  return seat;
}

function library(g) {
  const bookcase = recipe('grimoire-bookshelf');
  bookcase.getObjectByName('ShelfCurios').removeFromParent();
  const side = group(g, 1.178, 0, 0.434, Math.PI / 2);
  fit(side, bookcase, 0, 0.132, 0.631, 0.369, 0.938, 0.279);
  box(side, 0x766451, 0, 0.098, 0.118, 0.686, 0.196, 0.406);
  box(side, wood, 0, 0.237, 0.135, 0.748, 0.096, 0.438);
  box(side, beam, 0, 1.214, 0.196, 0.785, 0.047, 0.437);
  for (let i = 0; i < 9; i++) {
    const board = box(side, i % 2 ? 0x96523b : 0xb2623e, (i - 4) * 0.082, 1.253, 0.186, 0.081, 0.044, 0.462);
    board.rotation.x = 0.186;
  }

  for (const s of [-1, 1]) timber(side, beam, [s * 0.34, 0.933, 0.019], [s * 0.34, 1.203, 0.374], 0.045);
}

function glazing(g) {
  for (let k = 0; k < 4; k++) {
    const face = group(g, 0, 0, 0, (k * Math.PI) / 2);
    const w = k % 2 ? 1.84 : 2.51,
      z = k % 2 ? 1.26 : 0.94;
    box(face, beam, 0, 1.797, z, w, 0.098, 0.088);
    for (const a of [-1, 1]) {
      panel(face, a * w * 0.259, 1.536, z - 0.014, w * 0.138, 0.292);
      box(face, stone, a * w * 0.259, 1.356, z + 0.047, w * 0.166, 0.057, 0.103);
      for (let i = -1; i <= 1; i += 2)
        box(face, a * i > 0 ? beam : wood, a * w * 0.259 + i * w * 0.082, 1.533, z, 0.035, 0.4, 0.062);
      timber(face, wood, [a * w * 0.364, 1.353, z + 0.009], [a * w * 0.464, 1.737, z + 0.009], 0.046);
    }
    box(face, wood, 0, 1.539, z, 0.061, 0.492, 0.068);
    hanging(face, 0, 1.788, z + 0.058, k % 2 ? 0.293 : 0.376, 0.502);
  }
  for (const s of [-1, 1]) {
    const end = group(g, 0, 0, 0, s < 0 ? Math.PI : 0);
    for (const x of [-0.486, 0.486]) {
      panel(end, x, 2.039, 0.929, 0.215, 0.23);
      box(end, beam, x, 1.888, 0.95, 0.302, 0.043, 0.076);
    }
  }
  // Projecting bay, with narrow side lights and a clay canopy.
  const bay = group(g, -0.628, 0.207, 0.938);
  box(bay, 0x7e6e5a, 0, -0.082, 0.103, 0.954, 0.25, 0.59);
  box(bay, 0x9b876c, 0, 0.17, 0.103, 0.915, 0.34, 0.561);
  masonry(bay, 0.889, 0.385, 0.04, 0.298, 4, 2);
  box(bay, stone, 0, 0.018, 0.103, 0.942, 0.077, 0.606);
  box(bay, beam, 0, 0.574, 0.103, 0.835, 0.804, 0.478);
  for (let j = -1; j <= 1; j++) panel(bay, 0.247 * j, 0.638, 0.34, 0.185, 0.417);
  for (const s of [-1, 1]) {
    const end = group(bay, 0, 0, 0.186, (s * Math.PI) / 2);
    panel(end, 0, 0.638, 0.416, 0.195, 0.414);
  }
  box(bay, stone, 0, 0.378, 0.156, 0.944, 0.087, 0.484);
  roof(bay, 0, 0.979, 0.119, 0.964, 0.622, 0.186, 0xa45534);
}

export function university() {
  const root = recipe('alchemist-guildhall');
  const hall = root.getObjectByName('AlchemistGuildhall');
  // The guildhall contributes the two storeys, tie beams, corner
  // posts and foundation. Open a reading bay in the old side elevation.
  for (const part of [...hall.children]) {
    if (
      !part.isMesh ||
      part.position.y >= 1.8 ||
      !['d8cab0', '6c6a64', '4d3524'].includes(part.material.color.getHexString()) ||
      part.position.x === 0.58 ||
      part.position.x === -0.62 ||
      part.geometry.type === 'CylinderGeometry'
    )
      part.removeFromParent();
  }
  roof(hall, 0, 1.808, 0, 2.876, 2.231, 0.966);
  const seat = instrument(hall);
  library(hall);
  glazing(hall);
  box(hall, stone, 0, 0.237, 0, 2.711, 0.099, 2.145);
  for (const yaw of [0, Math.PI]) {
    const side = group(hall, 0, 0, 0, yaw);
    masonry(side, 2.297, yaw ? 0.88 : 0.84, 0.286, 0.915, 9, 7);
    if (yaw) for (const x of [-0.614, 0.614]) panel(side, x, 0.792, 0.895, 0.368, 0.464);
  }
  for (const s of [-1, 1]) {
    const f = group(hall, 0, 0, 0, (s * Math.PI) / 2);
    masonry(f, 1.682, 1.18, 0.283, 0.933, 7, 7);
    for (const x of s > 0 ? [0.463] : [-0.465, 0.465]) panel(f, x, 0.803, 1.197, 0.352, 0.539);
  }
  door(hall, 0.565, 0.284, 0.869, 0.547, 0.792);
  for (let k = 0; k < 4; k++) {
    box(hall, k % 2 ? stone : 0x998774, 0.565, 0.036 + 0.071 * k, 1.316 - k * 0.131, 0.935 - 0.05 * k, 0.072, 0.193);
  }
  const house = group();
  fit(house, root, 0.0343695, 0.21, 2.899937, 2.58, 3.85);
  // Cancel the two horizontal adjustments made to the house footprint.
  const scale = hall.getWorldScale(new Vector3());
  seat.scale.set(scale.y / scale.x, 1, scale.y / scale.z);
  return house;
}
