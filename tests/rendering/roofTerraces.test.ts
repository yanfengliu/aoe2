import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const adult = artwork.farmer.size[1] * unitFit('farmer', unitVisualProfile('villager')!).sy;
const homes = [
  ['oasisHouse', 'middle-eastern', false],
  ['oasisCourt', 'middle-eastern', true],
  ['templeHouse', 'mesoamerican', false],
  ['templeCourt', 'mesoamerican', true],
] as const;

it.each(homes)('fits a worker through the %s approaches', (key, style, court) => {
  const model = artwork[key];
  const { geometry } = decodeArtwork(model, undefined, key);
  const { sy } = buildingScale(key, 2, 2, style);
  const house = new Mesh(geometry, new MeshBasicMaterial());
  const up = new Vector3(0, 1, 0);
  const ray = new Raycaster();
  const leaves = court ? ([[], []] as number[][]) : ([[]] as number[][]);
  const cx = model.origin[0] + model.size[0] / 2,
    cz = model.origin[2] + model.size[2] / 2;
  try {
    const { position: p, color: c } = geometry.attributes;
    const color = new Color();
    // The central joint runs the full height of each pair of door leaves.
    for (let i = 0; i < p.count; i++) {
      if (color.fromBufferAttribute(c, i).getHex() !== 0x34251b) continue;
      leaves[court && p.getZ(i) + cz < 0.3 ? 1 : 0]!.push(p.getY(i));
    }
    for (const ys of leaves) {
      expect(ys.length).toBeGreaterThan(0);
      const ratio = ((Math.max(...ys) - Math.min(...ys)) * sy) / adult;
      expect(ratio).toBeGreaterThan(1.07);
      expect(ratio).toBeLessThan(1.2);
    }
    expect(geometry.index!.count / 3).toBeLessThan(12000);
    if (!court) return;
    // Walk a shoulder-width strip outwards under the sloping cloth.
    // Use the top step as floor height even on the downhill side.
    for (const x of [-0.112, 0, 0.112]) {
      for (const z of [0.683, 0.774, 0.848, 0.909]) {
        ray.set(new Vector3(x - 0.052 - cx, 0.09, z - cz), up);
        const [hit] = ray.intersectObject(house, false);
        expect(hit).toBeDefined();
        const clearance = (hit!.distance * sy) / adult;
        expect(clearance).toBeGreaterThan(1.1);
        expect(clearance).toBeLessThan(1.6);
      }
    }
  } finally {
    geometry.dispose();
    house.material.dispose();
  }
});
