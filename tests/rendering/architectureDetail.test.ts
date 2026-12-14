import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

// Inspect the same indexed, quantized surfaces the game draws. A roof
// course has small pitched faces, separated from vertical trim and
// near-horizontal walks by the slope of its normal.
function roof(id: ArtworkId) {
  const data = artwork[id];
  const { geometry } = decodeArtwork(data);
  try {
    const { position, heraldry } = geometry.attributes;
    const [width, height, depth] = data.size;
    const index = geometry.index!.array;
    const p = new Vector3(),
      u = new Vector3(),
      v = new Vector3();
    let area = 0,
      painted = 0,
      facets = 0,
      cloth = 0;
    for (let i = 0; i < index.length; i += 3) {
      p.fromBufferAttribute(position, index[i]);
      u.fromBufferAttribute(position, index[i + 1]);
      v.fromBufferAttribute(position, index[i + 2]);
      const elevation = (p.y + u.y + v.y) / 3;
      const normal = u.sub(p).cross(v.sub(p));
      const size = normal.length() / 2;
      const tint = heraldry.getX(index[i]);
      if (tint > 0.75) cloth += size;
      if (elevation < height * 0.24 || size < 1e-8) continue;
      const pitch = normal.y / (2 * size);
      if (pitch < 0.34 || pitch > 0.969) continue;
      area += size;
      if (tint > 0.5) painted += size;
      if (size < width * depth * 0.003) facets++;
    }
    return { area, painted, facets, cloth };
  } finally {
    geometry.dispose();
  }
}

it.each(['town', 'keep', 'range', 'workshop', 'wonder', 'chapel', 'forge'] as const)(
  'fits separate roof courses to the %s',
  (id) => {
    const { area, painted, facets, cloth } = roof(id);
    expect(facets).toBeGreaterThan(id === 'town' ? 950 : 220);
    expect(painted).toBeLessThan(area * 0.16);
    expect(cloth).toBeGreaterThan(0.05);
  },
);

// Unupgraded vehicles have no extra pennant. Both players must see
// different colors on the pitched surface in the game and the atlas.
it('keeps a visible heraldic panel on the basic covered cart', () => {
  const { area, painted, cloth } = roof('ram');
  expect(cloth).toBeGreaterThan(0.12);
  expect(painted / area).toBeGreaterThan(0.12);
});
