import { expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

function cart() {
  return decodeArtwork(artwork.cart, undefined, 'cart').geometry;
}

it('gives the parcel straps, planks, fittings, lashings and painted covering their own finishes', () => {
  const geometry = cart();
  try {
    const surfaces = new Set(geometry.getAttribute('finish').array);
    for (const name of ['wood', 'metal', 'cloth', 'leather', 'gold'] as const) {
      expect(surfaces.has(Finish[name]), name).toBe(true);
    }
    expect(surfaces.has(Finish.stone)).toBe(false);
  } finally {
    geometry.dispose();
  }
});

it('shows canvas from both inside and outside the folds over the cart rails', () => {
  const geometry = cart();
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  const material = geometry.getAttribute('finish');
  const slots = artwork.cart.axles!;
  const x = slots[0].x;
  const middle = (slots[0].z + slots[1].z) * 0.5;
  const ray = new Raycaster();
  function cloth(from: number, dx: number, z: number) {
    ray.set(new Vector3(x + from, 0.936, z), new Vector3(dx, 0, 0));
    const hit = ray.intersectObject(mesh).find(({ face }) => material.getX(face!.a) === Finish.cloth);
    expect(hit).toBeDefined();
    return Math.abs(hit!.point.x - x);
  }
  try {
    for (const side of [-1, 1]) {
      for (const dz of [0.187, 0.259, 0.307, 0.393]) {
        const outer = cloth(side, -side, middle + dz);
        const lining = cloth(0.27 * side, side, middle + dz);
        expect(lining).toBeGreaterThan(0.28);
        expect(outer).toBeLessThan(0.405);
        expect(outer - lining).toBeGreaterThan(0.002);
        expect(outer - lining).toBeLessThan(0.024);
      }
    }
  } finally {
    geometry.dispose();
    mesh.material.dispose();
  }
});

it('wraps the parcel in fabric and keeps both narrow cross straps leather', () => {
  const geometry = cart();
  const { position: p, finish } = geometry.attributes;
  const [a, b] = artwork.cart.axles!;
  const center = (a.z + b.z) / 2;
  try {
    for (const side of [-1, 1]) {
      const binding = new Set<number>(),
        cloth = new Set<number>();
      for (const i of geometry.index!.array) {
        const x = side * (p.getX(i) - a.x);
        const y = p.getY(i);
        const z = p.getZ(i) - center;
        if (!((z > 0.065 && z < 0.09) || (z > 0.47 && z < 0.49)) || y < 0.95 || y > 1.13) continue;
        if (x > 0.121 && x < 0.159) binding.add(i);
        if (x > 0.224 && x < 0.231) cloth.add(i);
      }
      expect(binding.size).toBeGreaterThanOrEqual(4);
      expect(cloth.size).toBeGreaterThanOrEqual(4);
      expect(new Set([...binding].map((i) => finish.getX(i)))).toEqual(new Set([Finish.leather]));
      expect(new Set([...cloth].map((i) => finish.getX(i)))).toEqual(new Set([Finish.cloth]));
    }
  } finally {
    geometry.dispose();
  }
});
