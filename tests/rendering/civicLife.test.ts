import { expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { Finish, surfaceType } from '../../src/rendering/foundry/surfaceTypes';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const sizes = {
  university: [2.899937, 3.85, 2.58],
  market: [3.034, 2.66112, 2.830368],
  barracks: [3.04, 2.627644, 2.87],
};

function inspect(id: keyof typeof sizes, test: (mesh: Mesh) => void) {
  const model = artwork[id];
  expect(model.size).toEqual(sizes[id]);
  const { geometry } = decodeArtwork(model);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    test(new Mesh(geometry, material));
  } finally {
    geometry.dispose();
    material.dispose();
  }
}

it('allows light between the rings of the university sundial, with visible metal from both axes', () => {
  inspect('university', (mesh) => {
    for (const dx of [0, 1]) {
      const dz = 1 - dx;
      const ray = new Raycaster();
      ray.ray.direction.set(-dx, 0, -dz);
      let hits = 0;
      for (let i = 0; i < 28; i++) {
        for (let j = 0; j < 20; j++) {
          const x = (i - 13.5) * 0.033;
          ray.ray.origin.set(2 * dx + x * dz, 3.076 + j * 0.036, 2 * dz + x * dx - 0.115);
          if (ray.intersectObject(mesh).length) hits++;
        }
      }
      expect(hits).toBeGreaterThan(25);
      expect(hits).toBeLessThan(245);
    }
  });
});

it('keeps a full passage under the raised gate to the barracks yard', () => {
  inspect('barracks', (mesh) => {
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1), 0, 1.53);
    for (const x of [-0.205, 0, 0.205]) {
      for (const y of [0.347, 0.588]) {
        ray.ray.origin.set(x, y, 1.52);
        expect(ray.intersectObject(mesh)).toHaveLength(0);
      }
      ray.ray.origin.set(x, 1.371, 1.52);
      expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
    }
  });
});

it('gives the market a continuously pitched canopy with no missing panels or vertical steps', () => {
  inspect('market', (mesh) => {
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.76);
    for (const x of [-0.23, 0.045, 0.28]) {
      let eaves = 0,
        previous = 0;
      for (let j = 0; j < 16; j++) {
        ray.ray.origin.set(x, 3, 0.467 - 0.043 * j);
        const hit = ray.intersectObject(mesh)[0];
        expect(hit, 'missing fabric').toBeDefined();
        const y = hit.point.y;
        if (!j) eaves = y;
        else expect(Math.abs(y - previous)).toBeLessThan(0.13);
        previous = y;
      }
      expect(previous - eaves).toBeGreaterThan(0.26);
    }
  });
});

it('keeps canvas distinct from wood and uses a reflective finish for the university brass', () => {
  const market = surfaceType('market', false);
  expect(market(0xe4ca9e, 0)).toBe(Finish.cloth);
  expect(market(0xb89560, 0)).toBe(Finish.cloth);
  expect(market(0x7c4c2a, 0)).toBe(Finish.wood);
  expect(surfaceType('university', false)(0xa58446, 0)).toBe(Finish.gold);
});
