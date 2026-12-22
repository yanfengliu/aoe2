import { expect, it } from 'vitest';
import { type BatchedMesh, type InstancedMesh, Matrix4, Scene, Vector3 } from 'three';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import type { UnitType } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { resolveUnitAnimationState } from '../../src/rendering/voxel/aoeVoxelUnitAnimation';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork } from '../../src/rendering/foundry/artwork';
import { horseDrawn } from '../../src/rendering/foundry/rolling';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { unit } from './helpers/voxelUnitAnimationFixtures';

const wheeled = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter(entityType => {
  const key = modelFor(unit({ entityType }));
  return key && artwork[key].axles?.length;
});

it.each(wheeled)('keeps a contact under each %s tyre as the axle turns', entityType => {
  const view = unit({ entityType, x: 2, y: 3 });
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.useSunMap(true);
  adapter.createSnapshot([view], 0);
  const frame = adapter.modelFrame()!;
  const body = frame.entities[0];
  const base = resolveUnitAnimationState(view, 'rolling', undefined, 0);
  try {
    for (const angle of [0, 1.27, 3.7]) {
      const animationState = {
        ...base.state, gaitPhaseRadians: angle * 2.3, directionX: Math.sin(angle), directionZ: Math.cos(angle),
      };
      models.update({ ...frame, entities: [{ ...body, animationState }] }, true);
      const patches = scene.getObjectByName('Foundry contacts') as InstancedMesh;
      const units = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
      const drawn = horseDrawn(modelFor(view)!);
      expect(patches.count).toBe(drawn ? 9 : 5);
      const contacts = Array.from({ length: patches.count }, (_, i) => {
        const matrix = new Matrix4();
        patches.getMatrixAt(i, matrix);
        return new Vector3().setFromMatrixPosition(matrix);
      });
      // Measure each tread from the submitted geometry, including the
      // unequal wheel radii on the Mangonel and the offset cart deck.
      for (const slot of [1, 2]) {
        const range = units.getGeometryRangeAt(units.getGeometryIdAt(slot))!;
        const axle = units.getMatrixAt(slot, new Matrix4());
        const p = new Vector3();
        for (const sign of [-1, 1]) {
          const bottom = new Vector3(0, Infinity, 0);
          for (let i = range.vertexStart; i < range.vertexStart + range.vertexCount; i++) {
            p.fromBufferAttribute(units.geometry.attributes.position, i);
            if (p.x * sign <= 0) continue;
            p.applyMatrix4(axle);
            if (p.y < bottom.y) bottom.copy(p);
          }
          expect(bottom.y).toBeCloseTo(body.ground, 2);
          const close = contacts.filter(c => c.distanceTo(bottom) < .067);
          expect(close).toHaveLength(1);
          expect(close[0].y).toBeCloseTo(body.ground + .006);
        }
      }
    }
    models.update(frame, false);
    expect(scene.getObjectByName('Foundry contacts')!.visible).toBe(false);
  } finally {
    models.dispose();
  }
});

it('retains earlier contacts as a column outgrows the initial batch', () => {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.useSunMap(true);
  const convoy = Array.from({ length: 70 }, (_, index) =>
    unit({ id: index + 1, entityType: 'siege-ram', x: index * 2, y: 2 }));
  try {
    adapter.createSnapshot(convoy, 0);
    models.update(adapter.modelFrame(), true);
    const patches = scene.getObjectByName('Foundry contacts') as InstancedMesh;
    expect(patches.count).toBe(convoy.length * 5);
    expect(patches.instanceMatrix.count).toBeGreaterThanOrEqual(patches.count);
    for (const [i, cart] of convoy.entries()) {
      const matrix = new Matrix4();
      patches.getMatrixAt(i * 5, matrix);
      expect(matrix.elements[12]).toBeCloseTo(cart.x + .5);
    }
    adapter.createSnapshot([]);
    models.update(adapter.modelFrame(), true);
    expect(patches.visible).toBe(false);
  } finally {
    models.dispose();
  }
});
