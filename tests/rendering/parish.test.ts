import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

// Use the final quantized model, including the same front faces
// the placement preview, replay and live town use.
describe('Western Wonder', () => {
  it('keeps the footprint and gives all four towers slate courses and visible player colours below them', () => {
    expect(artwork.wonder.size).toEqual([4.557, 4.936, 4.251]);
    const { geometry } = decodeArtwork(artwork.wonder);
    try {
      const { position, heraldry } = geometry.attributes;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const courses = new Set<number>();
          let cloth = 0;
          let paintedRoof = 0;
          for (let i = 0; i < position.count; i++) {
            if (position.getX(i) * sx < 1.36 || position.getZ(i) * sz < 1.21) continue;
            const y = position.getY(i);
            if (y > 2.84 && y < 3.65) {
              courses.add(Math.round(y * 100));
              if (heraldry.getX(i) > 0.75) paintedRoof++;
            }
            if (y > 1.4 && y < 2.6 && heraldry.getX(i) > 0.75) cloth++;
          }
          expect(courses.size).toBeGreaterThanOrEqual(8);
          expect(paintedRoof).toBe(0);
          expect(cloth).toBeGreaterThanOrEqual(6);
        }
    } finally {
      geometry.dispose();
    }
  });
  it('has a continuous flight of shallow steps up from the courtyard to the oak doors', () => {
    const { geometry } = decodeArtwork(artwork.wonder);
    const material = new MeshBasicMaterial();
    try {
      const model = new Mesh(geometry, material);
      const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
      for (const x of [-0.23, 0.03, 0.23]) {
        let previous = 0;
        for (const z of [2.06, 1.956, 1.835, 1.7]) {
          ray.ray.origin.set(x, 0.7, z);
          const y = ray.intersectObject(model)[0]?.point.y;
          expect(y, 'walkable tread at ' + x + ', ' + z).toBeDefined();
          if (previous) {
            expect(y! - previous).toBeGreaterThan(0.022);
            expect(y! - previous).toBeLessThan(0.072);
          }
          previous = y!;
        }
        expect(previous).toBeCloseTo(0.324, 2);
      }
    } finally {
      material.dispose();
      geometry.dispose();
    }
  });
});
