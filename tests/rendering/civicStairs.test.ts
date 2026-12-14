import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

// Walk from outside the footprint to each threshold or upper landing.
// Stop just before each door leaf and its lower metal hinges.
// Each sample is in local mesh coordinates. Compare rises in world tiles.
// A small interval includes the bevel of a curb without spanning two treads.
const entrances = [
  ['town', 'western-european', -0.17, 1.075],
  ['alpineHall', 'central-european', 0, 1.07],
  ['alpineHall', 'central-european', 1.083, 0.976],
  ['lagoonHall', 'mediterranean', -0.396, 1.242],
  ['lagoonHall', 'mediterranean', 1.174, 0.44],
  ['oasisHall', 'middle-eastern', 0, 1.218],
  ['oasisHall', 'middle-eastern', 1.237, 0.965],
  ['pagodaHall', 'east-asian', 0, 1.05],
  ['templeHall', 'mesoamerican', 1.009, 1.354],
  ['templeHall', 'mesoamerican', 0, 0.146],
  ['wonder', 'western-european', 0, 1.683],
  ['alpineAbbey', 'central-european', 0, 1.26],
  ['lagoonAbbey', 'mediterranean', 0, 0.613],
  ['oasisAbbey', 'middle-eastern', -0.063, 1.136],
  ['pagodaAbbey', 'east-asian', 0, 0.639],
  ['templeAbbey', 'mesoamerican', 0, 0.306],
] as const;

it.each(entrances)('steps up to %s (%s) at x = %s without a ledge', (id, style, x, threshold) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  const floor = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const mesh = new Mesh(geometry, floor);
    const w = id === 'wonder' ? 5 : id.endsWith('Abbey') ? 3 : 4;
    const { sy } = buildingScale(id, w, w, style);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const heights = [0];
    let steepest = 0;
    let y = 0;
    for (let z = artwork[id].size[2] * 0.5 + 0.015; z >= threshold; z -= 0.005) {
      // Cast from knee height to pass below overhangs.
      ray.ray.origin.set(x + 0.015, y + 0.25 / sy, z);
      y = ray.intersectObject(mesh, false)[0]?.point.y ?? 0;
      heights.push(y * sy);
      if (heights.length > 9) heights.shift();
      steepest = Math.max(steepest, Math.max(...heights) - Math.min(...heights));
    }
    expect(steepest).toBeLessThan(0.079);
    expect(y * sy).toBeGreaterThan(id === 'templeHall' && x === 0 ? 2 : 0.135);
  } finally {
    floor.dispose();
    geometry.dispose();
  }
});

// A screen can appear attached head-on even when the drum recedes
// half a tile behind it. Intersect the backing plane all the way out
// to the last bracket, between the grille bars, and under the sill.
it('backs the windows and corbels of the domed hall with continuous masonry', () => {
  const { geometry } = decodeArtwork(artwork.oasisHall, undefined, 'oasisHall');
  const wall = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const mesh = new Mesh(geometry, wall);
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1));
    for (const sign of [-1, 1]) {
      for (const x of [0.036, 0.34, 0.536, 0.704, 0.821, 0.936]) {
        for (const y of [0.219, 0.566, 0.836, 1.168, 1.371]) {
          ray.ray.origin.set(sign * x, y, -1.14);
          const support = ray.intersectObject(mesh, false).some(({ point }) => point.z < -1.209 && point.z > -1.224);
          expect(support, [sign * x, y].join(', ')).toBe(true);
        }
      }
    }
  } finally {
    wall.dispose();
    geometry.dispose();
  }
});
