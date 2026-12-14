import { expect, it } from 'vitest';
import { type InstancedBufferGeometry, type Mesh, Scene } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

const site: ProjectedEntityView = {
  id: 9,
  kind: 'building',
  layer: 'building',
  entityType: 'stable',
  owner: 1,
  x: 4,
  y: 10,
  tint: 0x3065be,
  generation: 0,
  footprintHeight: 3,
  footprintWidth: 3,
  size: 1,
  currentHp: 120,
  maxHp: 120,
  visualVariant: 'complete',
  isMemory: false,
  selected: true,
};

function sceneMeter() {
  const scene = new Scene(),
    world = new WorldModels(scene),
    adapter = new AoeVoxelAdapter({ models: true });
  const meter = scene.getObjectByName('Foundry markers') as Mesh<InstancedBufferGeometry>;
  const draw = (e: ProjectedEntityView, t = 0, zoom = 2.4) => {
    adapter.createSnapshot([e], t);
    world.update(adapter.modelFrame()!, true, { width: 1280, height: 800, center: { x: 4, y: 0, z: 10 }, zoom });
    const slot = meter.geometry.instanceCount - 1;
    expect(meter.geometry.getAttribute('marker').getZ(slot)).toBe(2);
    const p = meter.geometry.getAttribute('anchor');
    const anchor = projectVoxelPointToIso({ x: p.getX(slot), y: p.getY(slot), z: p.getZ(slot) }).y;
    const top = Math.min(
      ...world.surfaces
        .outlines(0)!
        .flat()
        .map(({ y }) => y),
    );
    return { anchor, top };
  };
  return { draw, world };
}

it.each([
  ['stable', 3],
  ['farm', 1],
  ['wonder', 5],
  ['archery-range', 3],
  ['market', 3],
  ['monastery', 3],
  ['university', 3],
  ['town-center', 4],
  ['barracks', 3],
  ['house', 2],
  ['dock', 3],
] as const)('anchors the %s meter at its projected peak before adding screen space padding', (entityType, width) => {
  const { world, draw } = sceneMeter();
  try {
    for (const [i, architecture] of (
      ['western-european', 'east-asian', 'mesoamerican', 'middle-eastern', 'central-european', 'mediterranean'] as const
    ).entries()) {
      const e = {
        ...site,
        entityType,
        architecture,
        footprintWidth: width,
        footprintHeight: width,
        selected: i % 2 === 0,
        currentHp: i % 2 ? 80 : 120,
      };
      const { top, anchor } = draw(e, 550 * i, i % 2 ? 1.2 : 2.4);
      expect(Math.abs(anchor - top)).toBeLessThan(0.01);
    }
  } finally {
    world.dispose();
  }
});

it('keeps the windmill label still above the full sweep of the four sails', () => {
  const { world, draw } = sceneMeter();
  try {
    for (const architecture of ['western-european', 'middle-eastern', 'east-asian'] as const) {
      const farm = { ...site, architecture, entityType: 'mill' as const, footprintWidth: 2, footprintHeight: 2 };
      const first = draw(farm).anchor;
      let closest = Infinity;
      for (let i = 0; i < 48; i++) {
        const { top, anchor } = draw(farm, i * 303);
        expect(anchor).toBeCloseTo(first, 4);
        expect(anchor).toBeLessThanOrEqual(top + 0.01);
        closest = Math.min(closest, top - anchor);
      }
      expect(closest).toBeLessThan(0.061);
    }
  } finally {
    world.dispose();
  }
});
