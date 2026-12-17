import { Vector3, type BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { breakBuilding } from '../../src/rendering/foundry/breakBuilding';
import { trimBuildingFaces } from '../../src/rendering/foundry/buildingFaces';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { builtSurface, dressBuilding } from '../../src/rendering/foundry/dressedBuilding';

// Count actual painted, camera-facing area. A surviving vertex on the
// back of a tower or a collapsed face under a roof cannot carry the colour.
function paintedArea(geometry: BufferGeometry) {
  const { position, heraldry } = geometry.attributes;
  const index = geometry.index!.array;
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let area = 0;
  for (let i = 0; i < index.length; i += 3) {
    const u = index[i],
      v = index[i + 1],
      w = index[i + 2];
    const amount = (heraldry.getX(u) + heraldry.getX(v) + heraldry.getX(w)) / 3;
    if (amount === 0) continue;
    a.fromBufferAttribute(position, u);
    b.fromBufferAttribute(position, v).sub(a);
    c.fromBufferAttribute(position, w).sub(a);
    const { x, y, z } = b.cross(c);
    area += (Math.max(0, x + y + z) * amount) / 2;
  }
  return area;
}

const models = (Object.keys(artwork) as ArtworkId[]).filter(builtSurface);
it.each(models)('keeps the owner recognizable through every break on %s', (key) => {
  const asset = artwork[key];
  const width = Math.min(asset.size[0], asset.size[2]);
  let normal = 0;
  for (let damage = 0; damage <= 9; damage++) {
    const { geometry } = decodeArtwork(asset, undefined, key);
    try {
      dressBuilding(key, geometry);
      if (damage > 0) breakBuilding(geometry, key, { key: 'hit' + damage, course: 1, damage });
      trimBuildingFaces(geometry);
      const area = paintedArea(geometry);
      if (!damage) normal = area;
      if (key === 'stonePlain') expect(area).toBe(0);
      else {
        expect(normal).toBeGreaterThan(0);
        expect(area, key + ' damage ' + damage).toBeGreaterThanOrEqual(Math.min(normal, width * width * 0.002));
      }
    } finally {
      geometry.dispose();
    }
  }
});
