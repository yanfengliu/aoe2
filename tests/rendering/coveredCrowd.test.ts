import { describe, expect, it } from 'vitest';
import { BatchedMesh, Group, OrthographicCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import type { ProjectedEntityView, UnitType } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';

function unit(id: number, y: number, selected = false, entityType: UnitType = 'villager'): ProjectedEntityView {
  return {
    id, entityType, layer: 'unit', kind: 'unit', x: 3, y, owner: selected ? 1 : 2,
    tint: 0x5482c6, generation: 0, footprintHeight: 1, footprintWidth: 1,
    size: .5, currentHp: 40, maxHp: 40, visualVariant: 'complete', isMemory: false, selected,
  };
}

/** Inspect the culled ranges Three actually uses, including its runtime
 * instance indices. Duplicated models all have the same start and count. */
function order(scene: Scene): number[] {
  const mesh = scene.getObjectByName('Foundry silhouettes') as BatchedMesh;
  const camera = new OrthographicCamera(-10, 10, 10, -10, .01, 50);
  camera.position.z = 24;
  camera.updateMatrixWorld();
  mesh.onBeforeRender({} as WebGLRenderer, scene, camera, mesh.geometry, mesh.material, new Group());
  // The vertex shader reads this index for each draw. The pinned Three
  // build has no public accessor for the submitted order.
  const ranges = mesh as BatchedMesh & {
    _multiDrawCount: number;
    _indirectTexture: { image: { data: Uint32Array } };
  };
  return Array.from(ranges._indirectTexture.image.data.subarray(0, ranges._multiDrawCount));
}

function crowd() {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const draw = (...units: ProjectedEntityView[]) => {
    adapter.createSnapshot(units, 220);
    models.update({ ...adapter.modelFrame()!, covered: new Set(units.map(u => u.id)) });
    return order(scene);
  };
  return { draw, models, scene };
}

describe('overlapping silhouettes', () => {
  it('spends the single cover sample on the selected worker first, then the nearest visible body', () => {
    const { draw, models } = crowd();
    try {
      expect(draw(unit(1, 2), unit(2, 8), unit(3, 5))).toEqual([1, 2, 0]);
      expect(draw(unit(1, 2, true), unit(2, 8), unit(3, 5))).toEqual([0, 1, 2]);
      expect(draw(unit(1, 2), { ...unit(2, 8, true), x: 30 }, unit(3, 5))).toEqual([2, 0]);
      expect(draw(unit(4, 3), unit(3, 5, true))).toEqual([1, 0]);
    } finally { models.dispose(); }
  });

  it('compares hulls, banks of oars and posed people together even when a slot changes role', () => {
    const { draw, scene, models } = crowd();
    try {
      expect(draw(unit(1, 2, true), unit(2, 9, false, 'galley'))[0]).toBe(0);
      const hull = draw(unit(2, 2, true, 'galley'), unit(1, 9));
      expect(hull.length).toBe(4);
      expect(hull.at(-1)).toBe(3);
      const mesh = scene.getObjectByName('Foundry silhouettes') as BatchedMesh;
      for (const slot of [0, 1, 2]) {
        const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
        const joints = mesh.geometry.getAttribute('joints');
        expect(joints.array.slice(3 * vertexStart, 3 * (vertexStart + vertexCount)).every(x => x === 0)).toBe(true);
      }
      expect(draw(unit(2, 2, false, 'galley'), unit(1, 9, true))[0]).toBe(3);
    } finally { models.dispose(); }
  });

  it('blends selected bodies last on a context without a stencil and restores the original order', () => {
    const { draw, models } = crowd();
    try {
      models.useCoverStencil(false);
      expect(draw(unit(1, 3, true), unit(2, 8), unit(3, 5))).toEqual([2, 1, 0]);
      models.useCoverStencil(true);
      expect(draw(unit(1, 3, true), unit(2, 8), unit(3, 5))).toEqual([0, 1, 2]);
    } finally { models.dispose(); }
  });

  it('keeps every rigid point fixed when reusing an animated slot or growing the pose texture', () => {
    const atlas = new PoseAtlas(1);
    try {
      atlas.data.fill(42);
      for (const slot of [0, 1, 12, 0]) {
        atlas.rigid(slot);
        const point = new Vector3(1.2, -3.5, .043);
        atlas.deform(slot, point, 0, 0, 0);
        expect(point.toArray()).toEqual([1.2, -3.5, .043]);
      }
    } finally { atlas.dispose(); }
  });
});
