import { describe, expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const { geometry } = decodeArtwork(artwork.dock);
const dock = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
const down = new Vector3(0, -1, 0);

function hits(x: number, z: number, top = 4) {
  return new Raycaster(new Vector3(x, top, z), down).intersectObject(dock);
}

describe('working waterfront', () => {
  it('rests on piles with clear openings beneath the loading edge', () => {
    for (const x of [-1.23, 0, 1.23]) {
      const feet = hits(x, 1.2).filter((hit) => hit.point.y < 0.003);
      expect(feet.length).toBeGreaterThan(0);
    }
    for (const x of [-0.63, 0.63]) {
      const bottom = hits(x, 1.2).at(-1);
      expect(bottom).toBeDefined();
      expect(bottom!.point.y).toBeGreaterThan(0.09);
    }
  });

  it('leaves the loading ramp unpainted while the dock still shows team colours', () => {
    const dye = geometry.getAttribute('heraldry');
    const ramp = hits(0.07, 0.44, 0.76)[0].face!;
    for (const v of [ramp.a, ramp.b, ramp.c]) expect(dye.getX(v)).toBe(0);
    expect(dye.array.some((channel: number) => channel > 0)).toBe(true);
  });

  it('has staggered tile edges and overlapping courses on both slopes', () => {
    for (const side of [-1, 1]) {
      const row = (x: number) =>
        Array.from({ length: 61 }, (_, i) => hits(side * x, -1.12 + 0.022 * i)[0].point.y);
      const edges = (ys: number[]) =>
        ys.flatMap((y, i) => (Math.abs(y - ys[i - 1]) > 0.002 ? [i] : []));
      const low = edges(row(1.19));
      const high = edges(row(1.03));
      expect(low.length).toBeGreaterThan(4);
      expect(high.filter((i) => !low.includes(i)).length).toBeGreaterThan(2);
    }
  });
});
