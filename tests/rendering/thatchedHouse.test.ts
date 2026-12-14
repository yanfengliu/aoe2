import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const adult = artwork.farmer.size[1] * unitFit('farmer', unitVisualProfile('villager')!).sy;

// Measure the actual inset under the lintel in the 3d-maker buildings.
// On the original thatched frame use the four door planks and subtract
// the stone step covering their bottom edge.
it.each(['croft', 'gable', 'cottage'] as const)('lets an adult step into the %s', (id) => {
  const { geometry } = decodeArtwork(artwork[id]);
  try {
    const { position: p, color: c } = geometry.attributes;
    const sy = buildingScale(id, 2, 2, 'western-european').sy;
    const door = [],
      step = [];
    const color = new Color();
    for (let i = 0; i < p.count; i++) {
      const pigment = color.fromBufferAttribute(c, i).getHex();
      if (id === 'cottage') {
        if (Math.abs(p.getX(i)) > 0.595) continue;
        if (pigment === 0xa06a38 && p.getZ(i) > 1.33) door.push(p.getY(i));
        if (pigment === 0xb8a288) step.push(p.getY(i));
      } else if (pigment === 0x322523 && p.getZ(i) > 0) door.push(p.getY(i));
    }
    expect(door.length).toBeGreaterThanOrEqual(8);
    if (id === 'cottage') expect(step.length).toBeGreaterThan(3);
    const opening = (Math.max(...door) - Math.max(Math.min(...door), ...step)) * sy;
    expect(opening / adult).toBeGreaterThan(1.07);
    expect(opening / adult).toBeLessThan(1.22);
  } finally {
    geometry.dispose();
  }
});

it('lays three staggered courses on each pitch with a continuous spread of stalks', () => {
  const { geometry } = decodeArtwork(artwork.cottage, undefined, 'cottage');
  try {
    const { position: p, finish, heraldry } = geometry.attributes;
    for (const side of [-1, 1]) {
      const courses = [new Set<number>(), new Set<number>(), new Set<number>()];
      for (let i = 0; i < p.count; i++) {
        if (finish.getX(i) !== Finish.bark || p.getY(i) < 2.21) continue;
        expect(heraldry.getX(i)).toBe(0);
        const z = side * p.getZ(i);
        if (z < 0.31) continue;
        courses[Math.min(2, Math.floor((z - 0.3) / 0.666))]!.add(Math.floor(p.getX(i) * 6));
      }
      for (const sections of courses) expect(sections.size).toBeGreaterThan(31);
    }
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});

// Sample the centres of the foundation blocks just below their top
// edges. A thin wood backing used to cut through the sloped stone.
it('keeps the masonry visible beneath the cabin woodpile', () => {
  const { geometry } = decodeArtwork(artwork.croft, undefined, 'croft');
  const wall = new Mesh(geometry, new MeshBasicMaterial());
  try {
    const ray = new Raycaster();
    const view = new Vector3(-1, 0, 0);
    const seen = [];
    for (let row = 0; row < 2; row++) {
      const pitch = 1.418 / 8;
      for (let i = 1; i < 7; i++) {
        const z = -0.165 + pitch * (i - 3.5 - row * 0.5);
        ray.set(new Vector3(1.4, row * 0.068 + 0.057, z), view);
        const [hit] = ray.intersectObject(wall, false);
        seen.push(hit?.face && geometry.attributes.finish.getX(hit.face.a));
      }
    }
    expect(seen).toEqual(Array(12).fill(Finish.stone));
  } finally {
    wall.material.dispose();
    geometry.dispose();
  }
});
