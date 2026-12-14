import { Color } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const adult = artwork.farmer.size[1] * unitFit('farmer', unitVisualProfile('villager')!).sy;
const buildings = [
  ['alpineHall', 'central-european', 3],
  ['lagoonHall', 'mediterranean', 2],
  ['pagodaHall', 'east-asian', 1],
  ['templeHall', 'mesoamerican', 3],
  ['oasisHall', 'middle-eastern', 3],
  ['alpineAbbey', 'central-european', 1],
  ['lagoonAbbey', 'mediterranean', 1],
  ['oasisAbbey', 'middle-eastern', 1],
  ['pagodaAbbey', 'east-asian', 1],
  ['templeAbbey', 'mesoamerican', 1],
] as const;

// Use the doors as built, including the individual wings. A shared
// overall peak height does not guarantee an adult fits under a lintel.
it.each(buildings)('scales all pedestrian doors of %s to one worker', (key, style, count) => {
  const { geometry } = decodeArtwork(artwork[key], undefined, key);
  const side = key.endsWith('Abbey') ? 3 : 4;
  const { sy } = buildingScale(key, side, side, style);
  const openings = new Map<number, number[]>();
  let tiles = 0;
  try {
    const { position: p, color: c, finish } = geometry.attributes;
    const color = new Color();
    for (let i = 0; i < p.count; i++) {
      if (finish.getX(i) === Finish.roof) tiles++;
      if (color.fromBufferAttribute(c, i).getHex() !== 0x34251b) continue;
      // Group the seam of each pair of leaves into one door.
      const column = Math.round(p.getX(i) * 4);
      if (!openings.has(column)) openings.set(column, []);
      openings.get(column)!.push(p.getY(i));
    }
    expect(openings.size).toBe(count);
    for (const ys of openings.values()) {
      const height = (Math.max(...ys) - Math.min(...ys)) * sy;
      expect(height / adult).toBeGreaterThan(1.07);
      expect(height / adult).toBeLessThan(1.22);
    }
    if (!key.startsWith('temple') && !key.startsWith('oasis')) expect(tiles).toBeGreaterThan(600);
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});
