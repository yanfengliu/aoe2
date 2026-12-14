import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Color } from 'three';

it.each(['mallet', 'hatchet', 'pick'] as const)('keeps the %s handle inside the curled fingers', (id) => {
  const { geometry: g } = decodeArtwork(artwork[id]);
  try {
    const p = g.attributes.position;
    const z = artwork[id].origin[2] + artwork[id].size[2] / 2;
    let radius = 0;
    const rows = new Set<number>();
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0.048 && p.getY(i) < 0.286) {
        radius = Math.max(radius, Math.hypot(p.getZ(i) + z, p.getX(i)));
        rows.add(p.getY(i));
      }
    expect(radius).toBeGreaterThan(0.012);
    expect(radius).toBeLessThan(0.023);
    expect(rows.size).toBeGreaterThan(6);
  } finally {
    g.dispose();
  }
});
it('keeps fruit inside the rim and leaves room to grasp the basket', () => {
  const { geometry: g } = decodeArtwork(artwork.fruitBasket);
  try {
    const { position: p, color: c } = g.attributes;
    const tint = new Color();
    let fruits = 0,
      top = 0,
      width = 0;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.449) width = Math.max(width, Math.abs(p.getX(i)));
      tint.fromBufferAttribute(c, i);
      if (tint.r > 0.24 && tint.r > tint.g * 6 && tint.r > tint.b * 4) {
        fruits++;
        top = Math.max(y, top);
      }
    }
    expect(width).toBeGreaterThan(0.01);
    expect(width).toBeLessThan(0.019);
    expect(fruits).toBeGreaterThan(90);
    expect(top).toBeGreaterThan(0.209);
    expect(artwork.fruitBasket.size[1] - top).toBeGreaterThan(0.125);
  } finally {
    g.dispose();
  }
});

it('reduces the carried fruit at a distance without losing height or transport clearance', () => {
  const full = decodeArtwork(artwork.fruitBasket).geometry;
  const small = decodeArtwork(artwork.fruitBasket, 'field').geometry;
  try {
    full.computeBoundingBox();
    small.computeBoundingBox();
    expect(small.index!.count / 3).toBeLessThan(1500);
    expect(full.index!.count / 3).toBeLessThan(6000);
    expect(small.index!.count).toBeLessThan(full.index!.count * 0.4);
    expect(full.boundingBox!.max.distanceTo(small.boundingBox!.max)).toBeLessThan(0.009);
    expect(full.boundingBox!.min.distanceTo(small.boundingBox!.min)).toBeLessThan(0.009);
  } finally {
    full.dispose();
    small.dispose();
  }
});
