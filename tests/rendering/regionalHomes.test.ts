import { Color } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const adult = artwork.farmer.size[1] * unitFit('farmer', unitVisualProfile('villager')!).sy;
const homes = [
  ['alpineHouse', 'central-european', 1],
  ['alpineCourt', 'central-european', 2],
  ['lagoonHouse', 'mediterranean', 1],
  ['lagoonCourt', 'mediterranean', 2],
] as const;

// Decode the actual door panels and central joints. Where the frontage
// turns around a corner, measure both the street and courtyard mouths.
it.each(homes)('gives the %s headroom on each approach', (key, style, count) => {
  const { geometry } = decodeArtwork(artwork[key], undefined, key);
  const { sy } = buildingScale(key, 2, 2, style);
  const probes = [[], []] as number[][];
  let tiles = 0;
  try {
    const { position: p, color: c, finish } = geometry.attributes;
    const color = new Color();
    for (let i = 0; i < p.count; i++) {
      const tone = color.fromBufferAttribute(c, i).getHex();
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      if (y < 0.81 && (tone === 0x34251b || (tone === 0x322523 && key.startsWith('alpine')))) {
        probes[count === 2 && x > 0.17 && z < 0 ? 1 : 0]!.push(y);
      }
      if (y > 0.818 && finish.getX(i) === Finish.roof) tiles++;
    }
    expect(probes.filter((a) => a.length)).toHaveLength(count);
    for (const values of probes.slice(0, count)) {
      const clearance = (Math.max(...values) - Math.min(...values)) * sy;
      expect(clearance / adult).toBeGreaterThan(1.07);
      expect(clearance / adult).toBeLessThan(1.2);
    }
    expect(tiles).toBeGreaterThan(700);
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});
