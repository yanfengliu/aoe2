import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

describe.each(['town', 'wonder'] as const)('stone yard under the western %s', (id) => {
  it('retains its placement bounds and has a battered, irregular edge on every side', () => {
    const model = artwork[id];
    expect(model.size).toEqual(id === 'town' ? [3.82, 4.771034, 3.5] : [4.557, 4.936, 4.251]);
    const { geometry } = decodeArtwork(model);
    const material = new MeshBasicMaterial();
    try {
      const mesh = new Mesh(geometry, material);
      const ray = new Raycaster();
      for (let edge = 0; edge < 4; edge++) {
        const out = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), (edge * Math.PI) / 2);
        const along = new Vector3(out.z, 0, -out.x);
        const d = model.size[edge % 2 ? 0 : 2] / 2;
        const w = model.size[edge % 2 ? 2 : 0] / 2;
        const samples = new Set<number>();
        let toe = 0,
          lip = 0;
        for (let i = 0; i < 73; i++) {
          ray.ray.direction.copy(out).negate();
          ray.ray.origin
            .copy(out)
            .multiplyScalar(d + 0.1)
            .addScaledVector(along, w * 1.84 * ((i + 0.5) / 73 - 0.5));
          for (const y of [0.023, 0.142]) {
            ray.ray.origin.y = y;
            const face = ray.intersectObject(mesh)[0];
            expect(face, 'continuous stonework above ground').toBeDefined();
            expect(face.distance).toBeLessThan(0.28);
            if (y < 0.05) {
              samples.add(Math.round(face.distance * 500));
              toe += face.distance;
            } else lip += face.distance;
          }
        }
        expect(samples.size).toBeGreaterThan(7);
        expect((lip - toe) / 73).toBeGreaterThan(0.025);
      }
    } finally {
      material.dispose();
      geometry.dispose();
    }
  });
});
