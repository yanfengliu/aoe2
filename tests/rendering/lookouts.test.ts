import { it, expect } from 'vitest';
import { Mesh, MeshBasicMaterial, Vector3, Raycaster, DoubleSide } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const sizes = {
  watch: [1.79, 3.89, 1.74],
  outpost: [1.84, 4.01, 1.94],
  tower: [1.476, 2.84681, 1.413],
};

it.each(['watch', 'outpost', 'tower'] as const)(
  'fits neutral rows of roofing above the %s and keeps the flags below in the original footprint',
  (id) => {
    const model = artwork[id];
    expect(model.size).toEqual(sizes[id]);
    const { geometry } = decodeArtwork(model);
    try {
      const { position, heraldry } = geometry.attributes;
      const rows = new Set<number>();
      let flags = 0;
      const h = model.size[1];
      for (let i = 0; i < position.count; i++) {
        const x = Math.abs(position.getX(i)),
          z = Math.abs(position.getZ(i)),
          y = position.getY(i) / h;
        const cloth = heraldry.getX(i) > 0.5;
        if (cloth && y > 0.33 && y < 0.78) flags++;
        if (
          id === 'tower'
            ? x > 0.347 && z > 0.34 && y > 0.66 && y < 0.837
            : Math.max(x, z) > 0.14 && y > (id === 'watch' ? 0.78 : 0.82) && y < 0.929
        ) {
          if (!cloth) rows.add(Math.round(y * 150));
        }
      }
      expect(rows.size).toBeGreaterThanOrEqual(7);
      expect(flags).toBeGreaterThan(20);
    } finally {
      geometry.dispose();
    }
  },
);

it('leaves a route up through the outpost hatch and uninterrupted sight lines through its upper cabin', () => {
  const { geometry } = decodeArtwork(artwork.outpost);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const post = new Mesh(geometry, material);
    const count = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 2, z - 0.05), new Vector3(0, 1, 0), 0, 0.34).intersectObject(post).length;
    for (const x of [0.351, 0.454, 0.558]) {
      expect(count(x, 0.727)).toBe(0);
      expect(count(x, 0.357)).toBeGreaterThan(0);
    }
    for (const [x, z] of [
      [0, 1],
      [1, 0],
    ]) {
      const ray = new Raycaster(new Vector3(x, 2.882, z - 0.05), new Vector3(-x, 0, -z), 0, 2);
      expect(ray.intersectObject(post)).toHaveLength(0);
    }
  } finally {
    geometry.dispose();
    material.dispose();
  }
});
