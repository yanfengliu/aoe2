import { expect, it } from 'vitest';
import { type BatchedMesh, Color, Matrix4, Scene, Vector3 } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { resourceFit, unitFit } from '../../src/rendering/foundry/modelShape';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const foot = unitFit('farmer', unitVisualProfile('villager')!);
const worker = artwork.farmer.size[1] * foot.sy;
const mounted = unitFit('horseman', unitVisualProfile('knight')!);
const horse = mounted.saddle * artwork[mounted.mount!].size[1];

// Each arched door has a dark vertical joint from sill to crown.
// Read these vertices from the shipped meshes, after map placement.
// The town's four entrances occupy separate bays along X.
function openings(key: ArtworkId, width: number) {
  const doors = new Map<number, number[]>();
  const { geometry } = decodeArtwork(artwork[key]);
  try {
    const { position: p, color: c } = geometry.attributes;
    const tone = new Color();
    for (let i = 0; i < p.count; i++) {
      if (tone.fromBufferAttribute(c, i).getHex() !== 0x34251b) continue;
      const x = p.getX(i);
      const bay = [...doors.keys()].find((center) => Math.abs(center - x) < 0.05) ?? x;
      const points = doors.get(bay) ?? [];
      points.push(p.getY(i));
      doors.set(bay, points);
    }
    const { sy } = buildingScale(key, width, width, 'western-european');
    return Array.from(doors.values(), (ys) => sy * (Math.max(...ys) - Math.min(...ys)));
  } finally {
    geometry.dispose();
  }
}

it('fits a villager in a hat through the hall, both wings and side door with room under the arch', () => {
  const doors = openings('town', 4);
  expect(doors.length).toBe(4);
  for (const h of doors) {
    expect(h / worker).toBeGreaterThan(1.07);
    expect(h / worker).toBeLessThan(1.48);
  }
});

it('keeps a walking villager under ordinary doors and a mounted soldier under the castle gate', () => {
  for (const [key, w] of [
    ['mill', 2],
    ['watch', 1],
    ['university', 2],
  ] as const) {
    const heights = openings(key, w);
    expect(heights.length).toBe(1);
    expect(heights[0]! / worker, key).toBeGreaterThan(1.06);
  }
  const crown = mounted.seat + artwork.horseman.size[1] * mounted.sy;
  expect(Math.max(...openings('keep', 4))).toBeGreaterThan(1.2 * crown);
});

const field: ProjectedEntityView = {
  id: 18,
  x: 5,
  y: 5,
  kind: 'resource',
  layer: 'resource',
  entityType: 'sheep',
  owner: null,
  generation: 0,
  currentHp: 1,
  maxHp: 1,
  size: 1,
  footprintHeight: 1,
  footprintWidth: 1,
  visualVariant: 'default',
  isMemory: false,
  selected: false,
  tint: 0xffffff,
};

it('keeps people, livestock and working horses at the scale of the same two-tile cottage', () => {
  const house = buildingScale('croft', 2, 2).height;
  expect(house / worker).toBeGreaterThan(3.25);
  expect(house / worker).toBeLessThan(4);
  expect(Math.abs(mounted.sy / foot.sy - 1)).toBeLessThan(0.05);
  expect(horse / worker).toBeGreaterThan(1.17);
  expect(horse / worker).toBeLessThan(1.45);
  for (const [id, low, high] of [
    ['sheep', 0.44, 0.6],
    ['wolf', 0.51, 0.71],
    ['boar', 0.6, 0.78],
    ['deer', 0.95, 1.22],
  ] as const) {
    const ratio = (resourceFit(id, { ...field, entityType: id }).sy * artwork[id].size[1]) / worker;
    expect(ratio).toBeGreaterThan(low);
    expect(ratio).toBeLessThan(high);
  }
});

it('shows the same size horse in the stable, pulling a cart and carrying a rider', () => {
  const scene = new Scene(),
    models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  try {
    adapter.createSnapshot(
      [
        {
          ...field,
          kind: 'building',
          layer: 'building',
          entityType: 'stable',
          footprintWidth: 3,
          footprintHeight: 3,
          owner: 1,
          visualVariant: 'complete',
        },
      ],
      0,
    );
    models.update(adapter.modelFrame()!);
    const m = (scene.getObjectByName('Foundry actors') as BatchedMesh).getMatrixAt(0, new Matrix4());
    const yard = new Vector3().setFromMatrixScale(m).y * artwork.paddockHorse.size[1];
    const draught = unitFit('cart', unitVisualProfile('trade-cart')!).sy * artwork.dray.size[1];
    expect(Math.abs(yard - draught) / yard).toBeLessThan(0.055);
    expect(Math.abs(yard - horse) / yard).toBeLessThan(0.08);
  } finally {
    models.dispose();
  }
});
