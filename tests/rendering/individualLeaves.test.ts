import { expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const species: ArtworkId[] = ['oak', 'elm', 'maple', 'linden', 'birch', 'pine', 'fir', 'cedar'];

// Count actual connected surfaces in the decoded draw. A shared midrib
// joins both halves of a blade. A new blade has its own vertices even
// when its petiole meets the same twig as another.
function surfaces(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  const root = Array.from({ length: position.count }, (_, i) => i);
  const find = (v: number): number => {
    while (root[v] !== v) v = root[v] = root[root[v]];
    return v;
  };
  const ix = geometry.index!.array;
  for (let i = 0; i < ix.length; i += 3) {
    root[find(ix[i])] = find(ix[i + 1]);
    root[find(ix[i])] = find(ix[i + 2]);
  }
  const groups = new Map<number, number>();
  for (let i = 0; i < position.count; i++) groups.set(find(i), (groups.get(find(i)) ?? 0) + 1);
  return [...groups.values()];
}

it.each(species)('projects the %s shadow from the same trunk as the leaves', id => {
  const model = artwork[id];
  const { geometry } = decodeArtwork(model, model.canopy![1]);
  try {
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    const slabs = model.hull!.slabs;
    for (const axis of [0, 2]) {
      const lo = Math.min(...slabs.map(s => s[axis] - s[axis + 3] / 2));
      const hi = Math.max(...slabs.map(s => s[axis] + s[axis + 3] / 2));
      // One quantization step and the offline slab's outward rounding.
      const tolerance = model.size[axis] / 65535 + .000061;
      expect(Math.abs(lo - bounds.min.getComponent(axis))).toBeLessThan(tolerance);
      expect(Math.abs(hi - bounds.max.getComponent(axis))).toBeLessThan(tolerance);
    }
  } finally { geometry.dispose(); }
});

it.each(species)('has separately folded leaves or needles and stable roots on the close %s', (id) => {
  const model = artwork[id];
  expect(model.close).toBeDefined();
  const light = decodeArtwork(model).geometry;
  const detailed = decodeArtwork(model, 'close').geometry;
  try {
    const position = detailed.getAttribute('position');
    const ix = detailed.index!;
    expect(ix.count / 3).toBeLessThan(12_000);
    expect(ix.array.every((i) => i < position.count)).toBe(true);
    expect(position.array.every(Number.isFinite)).toBe(true);
    expect(detailed.getAttribute('heraldry').array.every((value) => value === 0)).toBe(true);
    // Keep the distant silhouette porous. Hundreds of small leaf
    // blades or needle fans survive even on the cheapest crown.
    expect(surfaces(light).filter((n) => n === 3).length).toBeGreaterThan(160);
    const groups = surfaces(detailed);
    expect(groups.filter((n) => n >= 4 && n < 32).length).toBeGreaterThan(240);
    detailed.computeBoundingBox();
    light.computeBoundingBox();
    const h = model.size[1];
    expect(detailed.boundingBox!.min.y).toBe(0);
    expect(detailed.boundingBox!.max.y).toBeGreaterThan(h * 0.89);
    const roots = (g: BufferGeometry) => {
      const pos = g.getAttribute('position');
      const pts = new Set<string>();
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) >= 0.01 * h) continue;
        const p = new Vector3().fromBufferAttribute(pos, i);
        pts.add(p.toArray().join('/'));
      }
      return pts;
    };
    expect(roots(detailed)).toEqual(roots(light));
  } finally {
    detailed.dispose();
    light.dispose();
  }
});

it.each(['oak', 'elm', 'birch', 'maple', 'linden'] as const)(
  'carries both young and mature leaves on the %s twigs',
  (id) => {
    const { geometry } = decodeArtwork(artwork[id], 'close', id);
    try {
      const groups = surfaces(geometry);
      // A short leaf has a triangle pair for its stalk, three midrib
      // vertices and one edge vertex on either side. The elbows, twigs
      // and mature serrated blades have different connectivity.
      const young = groups.filter((n) => n === 8).length;
      const mature = groups.filter((n) => n >= 12 && n <= 20).length;
      expect(young).toBeGreaterThan(400);
      expect(mature).toBeGreaterThan(320);
      expect(young + mature).toBeGreaterThan(800);
    } finally {
      geometry.dispose();
    }
  },
);
