import type { BufferGeometry } from 'three';
import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../game/content/buildingFootprints';
import { artwork, type ArtworkId } from './artwork';
import { buildingFamily, buildingModels } from './modelSelection';
import { buildingScale } from './buildingScale';
import { SiteMesh, type Point } from './SiteMesh';
import { raiseWalls } from './raiseWalls';
import { breakBuilding } from './breakBuilding';
import { Finish } from './surfaceTypes';

const widths = new Map(
  Object.entries(buildingModels).map(([type, key]) => [
    key,
    AUTHORITATIVE_BUILDING_FOOTPRINTS[type as keyof typeof buildingModels].width,
  ]),
);
const ash = 0x87512c,
  oak = 0x693916,
  sawn = 0xb58049,
  hemp = 0xd9b776;

function tackle(
  mesh: SiteMesh,
  point: (t: number, y: number, offset?: number) => Point,
  end: number,
  height: number,
  unit: number,
  rise: number,
) {
  // A braced lifting arm bears on the end post. The two slings meet at
  // the hook and cradle the pallet below the masonry.
  const beam = unit * 0.055,
    rope = unit * 0.013;
  const high = height + 0.474;
  mesh.beam(point(end, height + 0.191), point(end, high + 0.042), beam, beam, oak);
  mesh.beam(point(end - 0.207, high), point(end + 0.522, high), beam, beam, ash);
  mesh.beam(point(end, height + 0.185), point(end + 0.287, high), beam * 0.73, beam * 0.73, 0x995d2e);
  const t = end + 0.419;
  mesh.beam(point(t - 0.06, high), point(t + 0.06, high), beam * 1.24, beam * 1.24, 0x43322a, Finish.metal);
  mesh.beam(point(end - 0.148, high + 0.046), point(t, high + 0.046), rope, rope, hemp);
  mesh.beam(point(end - 0.148, high + 0.045), point(end - 0.019, height + 0.019), rope, rope, hemp);
  const base = height * 0.613,
    hook = point(t, base + 0.351);
  mesh.beam(point(t, high + 0.045), hook, rope, rope, hemp);
  for (const sign of [-1, 1]) {
    const offset = sign * 0.064;
    mesh.beam(point(t - 0.169, base, offset), point(t + 0.169, base, offset), unit * 0.115, rise * 0.033, 0xb17e46);
    mesh.beam(
      point(t - 0.111, base + 0.088, offset),
      point(t + 0.111, base + 0.088, offset),
      0.111 * unit,
      0.139 * rise,
      sign > 0 ? 0xa39b87 : 0xc7bca6,
      Finish.stone,
    );
    for (const corner of [-1, 1]) mesh.beam(point(t + 0.138 * corner, base, sign * 0.112), hook, rope, rope, hemp);
  }
}

// Sizes are in world units so a ladder's rung spacing stays aligned to a
// person, even on the same house cut in two different model scales.
function bank(
  mesh: SiteMesh,
  along: boolean,
  side: number,
  start: number,
  end: number,
  height: number,
  unit: number,
  rise: number,
  outer: boolean,
) {
  const point = (t: number, y: number, offset = 0): Point =>
    along ? [t * unit, y * rise, (side + offset) * unit] : [(side + offset) * unit, y * rise, t * unit];
  const post = 0.042 * unit,
    rail = 0.029 * unit;
  const bays = Math.ceil((end - start) / 0.79);
  const lifts = Math.max(1, Math.ceil(height / 0.74));
  const step = height / lifts;
  for (let j = 0; j <= bays; j++) {
    const t = start + ((end - start) * j) / bays;
    const top = height + 0.196 + 0.019 * ((j + 2) % 3);
    mesh.beam(point(t, 0), point(t, top), post, post, j % 2 ? ash : oak);
    mesh.beam(point(t, top), point(t, top + 0.01), post, post, 0xddb77c);
    for (let l = 1; l <= lifts; l++) {
      const h = l * step;
      mesh.beam(point(t, h - 0.055, -0.189), point(t, h - 0.055, 0.034), rail, rail, ash);
      for (let n = 0; n < 2; n++) {
        const y = h - 0.032 + n * 0.016;
        mesh.beam(point(t, y), point(t, y + 0.013), post * 1.19, post * 1.19, hemp);
      }
      if (j === bays) continue;
      const right = start + ((end - start) * (j + 1)) / bays;
      const lo = h - step + 0.072;
      const a = (l + j) % 2 === 0;
      mesh.beam(point(t, a ? lo : h - 0.04, 0.018), point(right, a ? h - 0.04 : lo, 0.018), rail * 0.89, rail, ash);
    }
  }
  for (let i = 0; i < 2; i++) {
    const offset = -0.063 - i * 0.092;
    mesh.beam(
      point(start - 0.053, height - 0.024, offset),
      point(end + 0.044 - i * 0.024, height - 0.024, offset),
      0.087 * unit,
      0.045 * rise,
      i ? sawn : 0x9f6338,
    );
  }
  mesh.beam(point(start - 0.014, height + 0.14), point(end + 0.018, height + 0.14), rail, rail, ash);
  if (!outer) return;
  if (height > 1.26 && end - start > 1.4) tackle(mesh, point, end, height, unit, rise);

  // A beaten strip of the owner's cloth hangs below the working deck.
  const centre = end - 0.219;
  const bottom = Math.max(0.064, height - 0.226);
  mesh.beam(
    point(centre - 0.123, bottom, 0.043),
    point(centre + 0.123, bottom, 0.043),
    0.014 * unit,
    0.022 * rise,
    0xe0bf63,
    Finish.gold,
  );
  mesh.beam(
    point(centre - 0.123, (height + bottom) / 2, 0.04),
    point(centre + 0.123, (height + bottom) / 2, 0.04),
    0.012 * unit,
    (height - bottom) * rise,
    0xffffff,
    Finish.cloth,
    255,
  );
  mesh.beam(point(centre - 0.152, height, 0.04), point(centre + 0.152, height, 0.04), rail, rail, oak);
  // The ladder rests against the near edge with a broader stance at
  // ground level. Leave an open run beside it for a builder.
  if (height < 0.346) return;
  const foot = start + 0.197;
  const rung = (y: number, x: number) => point(foot + x, y, 0.155 - (0.116 * y) / height);
  for (const x of [-0.092, 0.092]) mesh.beam(rung(0, x), rung(height + 0.093, x), 0.024 * unit, 0.024 * unit, sawn);
  for (let n = 0, y = 0.084; y < height; y += 0.102, n++) {
    mesh.beam(rung(y, -0.098), rung(y, 0.098), 0.022 * unit, 0.022 * rise, n % 2 ? 0xb1804b : 0xcd955b);
  }
}

export function raiseSite(g: BufferGeometry, key: ArtworkId, course: number, damage = 0) {
  const mesh = new SiteMesh(g);
  const width = widths.get(buildingFamily(key)) ?? 1;
  const { sx, sy, height } = buildingScale(key, width, width);
  const level = artwork[key].size[1] * course;
  raiseWalls(mesh, level, 1 / sx, key);
  // The lifting gear stands on its own posts. Cutting it with the wall
  // can leave a loaded sling in mid-air, with no jib or rope above it.
  if (damage) {
    mesh.write();
    breakBuilding(g, key, { key, course, damage }, addGear);
    return;
  }
  addGear(mesh);
  mesh.write();

  function addGear(mesh: SiteMesh) {
    const deck = Math.min(height * 0.73, height - 0.257, Math.max(0.26, height * course - 0.15));
    const reach = width / 2;
    const near = reach - (deck < 0.346 ? 0.077 : 0.192);
    bank(mesh, true, near, -reach * 0.836, width > 1 ? reach * 0.232 : reach * 0.702, deck, 1 / sx, 1 / sy, true);
    if (width > 1) {
      bank(
        mesh,
        false,
        reach - 0.066,
        -reach * 0.85,
        reach * 0.37,
        Math.max(0.276, deck * 0.874),
        1 / sx,
        1 / sy,
        false,
      );
    }
    if (width > 1 && course < 0.86) {
      // Stacked, strapped stock occupies the garden or work yard until
      // the last lift. The approach to the central doorway stays clear.
      const bed = key === 'range' || key === 'stable' || key === 'barracks' ? 0.069 : 0;
      const stock = key === 'gable' || key === 'croft' || key === 'range' || key === 'stable';
      if (stock) {
        const left = reach - 0.572,
          right = reach - 0.08,
          z = reach - 0.222;
        const pile = course < 0.4 ? 3 : course < 0.67 ? 2 : 1;
        for (let i = 0; i < pile; i++)
          for (let j = -1; j <= 1; j++) {
            const h = (bed + 0.035 + i * 0.071) / sy;
            mesh.beam(
              [(left + j * 0.015) / sx, h, (z + j * 0.082) / sx],
              [(right - i * 0.016) / sx, h, (z + j * 0.082) / sx],
              0.079 / sx,
              0.069 / sy,
              [0x995532, 0x6f401e, 0xb87e4d][(i + j + 1) % 3],
            );
          }
        for (const t of [left + 0.109, right - 0.127]) {
          const top = (bed + pile * 0.071) / sy;
          mesh.beam([t / sx, top, (z - 0.134) / sx], [t / sx, top, (z + 0.134) / sx], 0.028 / sx, 0.017 / sy, oak);
          for (const side of [-1, 1]) {
            const at = (z + side * 0.124) / sx;
            mesh.beam([t / sx, bed / sy, at], [t / sx, top, at], 0.028 / sx, 0.013 / sx, oak);
          }
        }
      }
    }
  }
}
