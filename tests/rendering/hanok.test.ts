import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const adult = artwork.farmer.size[1] * unitFit('farmer', unitVisualProfile('villager')!).sy;

const homes = ['pagodaHouse', 'pagodaCourt'] as const;
it.each(homes)('fits a standing worker through both tracks of %s', (key) => {
  const model = artwork[key],
    court = key === 'pagodaCourt';
  const { geometry } = decodeArtwork(model, undefined, key);
  const { sy } = buildingScale(key, 2, 2, 'east-asian');
  try {
    const joints: number[][] = court ? [[], []] : [[]];
    const { position: p, color: c } = geometry.attributes;
    const color = new Color();
    for (let i = 0; i < p.count; i++) {
      if (color.fromBufferAttribute(c, i).getHex() !== 0x34251b) continue;
      joints[court && p.getZ(i) < 0 ? 1 : 0]!.push(p.getY(i));
    }
    for (const ys of joints) {
      expect(ys.length).toBeGreaterThan(0);
      const height = (Math.max(...ys) - Math.min(...ys)) * sy;
      expect(height / adult).toBeGreaterThan(1.07);
      expect(height / adult).toBeLessThan(1.2);
    }
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});

it.each(homes)('covers the %s ridge and lifts all four tiled corners', (key) => {
  const model = artwork[key],
    court = key === 'pagodaCourt';
  const { geometry } = decodeArtwork(model, undefined, key);
  const house = new Mesh(geometry, new MeshBasicMaterial());
  const ray = new Raycaster(),
    down = new Vector3(0, -1, 0);
  const { finish } = geometry.attributes;
  // Sample in the original porch frame, including the quarter turn
  // and the narrower front of the courtyard plot. Ignore cloth above.
  const crown = (x: number, z: number) => {
    const u = (court ? z * 0.882 - 0.034 : x) - model.origin[0] - model.size[0] / 2;
    const v = (court ? -x * 0.83 - 0.115 : z) - model.origin[2] - model.size[2] / 2;
    ray.set(new Vector3(u, 1.8, v), down);
    return (
      ray.intersectObject(house, false).find((hit) => hit.face && finish.getX(hit.face.a) === Finish.roof)?.point.y ?? 0
    );
  };
  try {
    let lowest = Infinity;
    for (let i = -7; i <= 7; i++) {
      for (let j = -5; j <= 5; j++) {
        lowest = Math.min(lowest, crown(i * 0.132, -0.066 + j * 0.149));
      }
    }
    expect(lowest).toBeGreaterThan(0.99);
    for (const sign of [-1, 1]) {
      const z = -0.066 + sign * 0.742;
      const center = crown(0, z);
      expect(crown(-0.911, z) - center).toBeGreaterThan(0.041);
      expect(crown(0.911, z) - center).toBeGreaterThan(0.041);
      expect(crown(0, -0.066) - center).toBeGreaterThan(0.37);
    }
  } finally {
    geometry.dispose();
    house.material.dispose();
  }
});

// A narrow cut between the boards intermittently exposes the dark
// backing. Sample the actual walkable surface across all three joints.
it.each(homes)('closes the seams in the %s porch deck', (key) => {
  const model = artwork[key];
  const { geometry } = decodeArtwork(model, undefined, key);
  const house = new Mesh(geometry, new MeshBasicMaterial());
  const ray = new Raycaster(),
    down = new Vector3(0, -1, 0);
  try {
    for (let i = 0; i < 82; i++) {
      const x = -0.349,
        z = 0.309 + i * 0.0021;
      const [u, v] = key === 'pagodaCourt' ? [0.882 * z - 0.034, -0.83 * x - 0.115] : [x, z];
      ray.set(
        new Vector3(u - model.origin[0] - model.size[0] * 0.5, 0.302, v - model.origin[2] - model.size[2] * 0.5),
        down,
      );
      const [hit] = ray.intersectObject(house, false);
      expect(hit?.point.y).toBeCloseTo(0.288, 2);
    }
  } finally {
    geometry.dispose();
    house.material.dispose();
  }
});
