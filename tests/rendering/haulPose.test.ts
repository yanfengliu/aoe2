import { expect, it } from 'vitest';
import { type BatchedMesh, Matrix4, Scene, Vector3 } from 'three';
import { unit } from './helpers/voxelUnitAnimationFixtures';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { VILLAGER_MODELS, villagerModel } from '../../src/game/content/villagerAppearance';

const loads = { food: 'foodLoad', gold: 'goldLoad', stone: 'stoneLoad', wood: 'woodLoad' } as const;

// Measure the submitted geometry relative to the animated body, at both
// equipment detail levels. A static prop near the unit cannot pass the turn.
it.each(VILLAGER_MODELS)('keeps each load high on the back of a walking %s and within the same pick target', key => {
  const id = 3 + VILLAGER_MODELS.indexOf(key);
  expect(villagerModel(id)).toBe(key);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const worker = unit({ id, entityType: 'villager', selected: true });
  try {
    let sample = 0;
    for (const haul of Object.keys(loads) as (keyof typeof loads)[]) {
      const cargo = artwork[loads[haul]];
      for (const zoom of [1.2, 2.4]) {
        const view = { center: { x: worker.x, y: 0, z: worker.y }, width: 1440, height: 900, zoom };
        const draw = (carrying: boolean, phase: number) => {
          adapter.createSnapshot([carrying ? { ...worker, haul } : worker], sample++ * 30);
          const frame = adapter.modelFrame()!;
          const item = frame.entities[0];
          const animationState = {
            ...item.animationState!,
            directionX: Math.sin(phase), directionZ: Math.cos(phase),
            gaitPhaseRadians: phase, locomotionWeight: 1,
          };
          models.update({ ...frame, entities: [{ ...item, animationState }] }, false, view);
          return models.stats();
        };
        const empty = draw(false, 0);
        expect(empty.scenery).toBe(0);
        const centers: Vector3[] = [];
        for (let step = 0; step < 8; step++) {
          const stats = draw(true, step * Math.PI / 4);
          expect(stats.scenery).toBe(1);
          const { geometry } = decodeArtwork(cargo);
          try {
            expect(stats.triangles - empty.triangles).toBe(geometry.index!.count / 3);
          } finally {
            geometry.dispose();
          }
          const instance = (name: string) => (scene.getObjectByName('Foundry ' + name) as BatchedMesh)
            .getMatrixAt(0, new Matrix4());
          const relative = instance('actors').invert().multiply(instance('rigid units'));
          const center = new Vector3(0, cargo.size[1] / 2, 0).applyMatrix4(relative);
          centers.push(center);
          expect(Math.abs(center.x)).toBeLessThan(.157);
          expect(center.y / artwork[key].size[1]).toBeGreaterThan(.48);
          expect(center.y / artwork[key].size[1]).toBeLessThan(.81);
          expect(center.z).toBeLessThan(-.15);
          expect(center.z).toBeGreaterThan(-.47);
          const outlines = models.surfaces.outlines(0)!;
          expect(outlines).toHaveLength(2);
          expect(models.surfaces.outlines(1)).toBeUndefined();
          const load = outlines[1];
          const x = load.reduce((sum, p) => sum + p.x, 0) / load.length;
          const y = load.reduce((sum, p) => sum + p.y, 0) / load.length;
          expect(models.surfaces.height(0, worker, x, y)).not.toBeNull();
        }
        expect(centers.some(p => p.distanceTo(centers[0]) > .015)).toBe(true);
        expect(draw(false, 0).scenery).toBe(0);
      }
    }
  } finally {
    models.dispose();
  }
});
