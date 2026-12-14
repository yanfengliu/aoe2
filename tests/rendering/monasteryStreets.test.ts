import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

// Check the opening from the rear as well as from the entrance.
// A steep nave or an upturned ridge must not cross the bell.
it.each([
  ['alpineAbbey', 3.405, 0xba9442, 168],
  ['pagodaAbbey', 2.77, 0xc9b69d, 56],
] as const)('leaves the bell of %s exposed between its posts', (id, height, tint, faces) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const { color, finish } = geometry.attributes;
    const rgb = new Color();
    let corners = 0;
    for (const i of geometry.index!.array) {
      if (rgb.fromBufferAttribute(color, i).getHex() !== tint) continue;
      expect(finish.getX(i)).toBe(Finish.metal);
      corners++;
    }
    expect(corners).toBe(faces * 3);
    const model = new Mesh(geometry, material);
    for (const sign of [-1, 1]) {
      const ray = new Raycaster(new Vector3(0.057, height, sign * 3), new Vector3(0, 0, -sign));
      const bell = ray.intersectObject(model, false)[0]?.face;
      expect(bell).toBeDefined();
      expect(new Color().fromBufferAttribute(geometry.attributes.color, bell!.a).getHex()).toBe(tint);
      for (const x of [-0.226, 0.226]) {
        ray.ray.origin.x = x;
        expect(ray.intersectObject(model, false)).toHaveLength(0);
      }
    }
  } finally {
    material.dispose();
    geometry.dispose();
  }
});

it('retains fourteen fluted stone shafts around the Mediterranean sanctuary', () => {
  const { geometry } = decodeArtwork(artwork.lagoonAbbey, undefined, 'lagoonAbbey');
  try {
    const { color, position, finish } = geometry.attributes;
    const rgb = new Color();
    const cols = new Map<string, Set<number>>();
    for (let i = 0; i < position.count; i++) {
      const pigment = rgb.fromBufferAttribute(color, i).getHex();
      if (pigment !== 0xcfbda2 && pigment !== 0xe0d0b4) continue;
      expect(finish.getX(i)).toBe(Finish.stone);
      const x = position.getX(i),
        z = position.getZ(i);
      // The two inner columns flank the entrance at +/-0.416.
      const centre = Math.abs(x) < 0.7 ? Math.sign(x) * 0.416 : Math.sign(x) * 1.236;
      const row = Math.round((z + 1.314) / 0.5665);
      const key = [centre, row].join('/');
      const angles = cols.get(key) ?? new Set<number>();
      const radians = Math.atan2(z + 1.314 - 0.5665 * row, x - centre);
      angles.add((28 + Math.round((14 * radians) / Math.PI)) % 28);
      cols.set(key, angles);
    }
    expect(cols.size).toBe(14);
    for (const angles of cols.values()) expect(angles.size).toBe(28);
  } finally {
    geometry.dispose();
  }
});
