import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { expect, it } from 'vitest';
import { Matrix4, Scene, type BatchedMesh } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { type ArtworkId, artwork } from '../../src/rendering/foundry/artwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { resourceFit } from '../../src/rendering/foundry/modelShape';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';

const grove = new Map<ArtworkId, ProjectedEntityView>();
for (let i = 0; i < 128; i++) {
  const view: ProjectedEntityView = {
    id: i, entityType: 'tree', x: i % 16, y: i >> 4, generation: 0, owner: null,
    kind: 'resource', layer: 'resource', size: .8, tint: 0x365f1a,
    footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    isMemory: false, selected: false, currentHp: null, maxHp: null,
  };
  grove.set(modelFor(view)!, view);
}

it('leaves the logs on the near side with a cut end visible, including on a rotated woodline', () => {
  const angles = new Set<number>();
  for (let i = 0; i < 256; i++) {
    const tree = { ...[...grove.values()][0], x: i % 16, y: i >> 4, woodPile: 1 as const };
    const { yaw } = resourceFit(modelFor(tree)!, tree);
    // The logs lie along local X on the positive Z side. In the fixed
    // isometric camera, X+Z goes toward us and X-Z across the screen.
    const c = Math.cos(yaw), s = Math.sin(yaw);
    expect(s + c).toBeGreaterThan(.55);
    expect(Math.abs(c - s)).toBeGreaterThan(.55);
    angles.add(yaw);
  }
  expect(angles.size).toBeGreaterThan(200);
});

it('shows the right bark and pile, keeps the root on the ground and drops the old canopy hit', () => {
  expect(grove.size).toBe(8);
  const scene = new Scene();
  const world = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const trees = [...grove.values()];
  try {
    for (const zoom of [1, 2.4]) {
      const draw = (woodPile?: 1 | 3) => {
        adapter.createSnapshot(trees.map(t => ({ ...t, woodPile })));
        const frame = adapter.modelFrame()!;
        world.update(frame, false, zoom);
        expect(world.stats().scenery).toBe(trees.length);
        const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
        return frame.entities.map(({ entity: e, ground }, i) => {
          const key = modelFor(e)!;
          const species = modelFor({ ...e, woodPile: undefined })!;
          expect(modelFor({ ...e, isMemory: true })).toBe(species);
          if (woodPile) {
            const bark = species === 'birch' ? 'Birch' : 'Trunk';
            expect(key).toBe((woodPile === 3 ? 'cut' : 'last') + bark);
            expect(artwork[key].shade).toBeUndefined();
            const { sx, sy, sz, yaw } = resourceFit(key, e);
            expect(yaw).toBe(resourceFit(key, { ...e, id: -1 }).yaw);
            expect(sx).toBe(sy);
            expect(sz).toBe(sy);
            expect(sy).toBeGreaterThan(.91);
            expect(sy).toBeLessThan(1.09);
            const at = (y: number) => {
              const p = projectVoxelPointToIso({ x: e.x + .5, z: e.y + .5, y: ground + y });
              return world.surfaces.height(i, e, p.x, p.y);
            };
            expect(at(.16)).toBeGreaterThan(0);
            expect(at(1)).toBeNull();
          }
          const matrix = batch.getMatrixAt(i, new Matrix4());
          expect(matrix.elements[12]).toBeCloseTo(e.x + .5);
          expect(matrix.elements[13]).toBeCloseTo(ground);
          expect(matrix.elements[14]).toBeCloseTo(e.y + .5);
          return { matrix: matrix.elements, geometry: batch.getGeometryIdAt(i) };
        });
      };
      const full = draw();
      const half = draw(3);
      const last = draw(1);
      half.forEach((p, i) => {
        expect(p.matrix).toEqual(last[i].matrix);
        expect(p.geometry).not.toBe(last[i].geometry);
        expect(p.geometry).not.toBe(full[i].geometry);
      });
      expect(draw()).toEqual(full);
    }
  } finally {
    world.dispose();
  }
});

it('brings down the ordered tree at its own roots and resumes the fall after loading', () => {
  const seed = 'shared-gathering-tree-fixture';
  const live = createSimulationBridge(seed);
  const worker = live.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  const tree = live.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
  expect(live.selectEntityById(worker.id) && live.issueContextCommandAtEntity(tree.id)).toBe(true);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const sample = (game: typeof live, tick: number) => {
    const views = game.getRenderState().entities;
    const resource = views.find(e => e.id === tree.id)!;
    const cutter = views.find(e => e.id === worker.id)!;
    expect(cutter.activeVerb).toBe('chopping');
    expect(cutter.workTarget).toEqual({ id: tree.id, generation: resource.generation });
    expect(resource).toMatchObject({ x: tree.x, y: tree.y, entityType: 'tree' });
    expect(views.some(v => v.id !== tree.id && (v.woodPile || v.treeFall))).toBe(false);
    adapter.createSnapshot([resource], tick * 100);
    models.update(adapter.modelFrame()!, false, 2.4);
    const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
    const m = batch.getMatrixAt(0, new Matrix4()).elements;
    expect(m[12]).toBeCloseTo(tree.x + .5);
    expect(m[14]).toBeCloseTo(tree.y + .5);
    return { shape: batch.getGeometryIdAt(0), up: m[5]! / Math.hypot(m[4]!, m[5]!, m[6]!), resource };
  };
  try {
    for (let t = 0; t < 93; t++) live.step(100);
    const standing = sample(live, 93);
    expect(standing.up).toBeCloseTo(1);
    expect(standing.resource.woodPile).toBeUndefined();
    live.step(100);
    const cut = sample(live, 94);
    expect(cut.resource.treeFall?.tick).toBe(94);
    expect(cut.resource.woodPile).toBe(3);
    expect(cut.shape).toBe(standing.shape);
    for (let t = 0; t < 6; t++) live.step(100);
    const leaning = sample(live, 100);
    expect(leaning.shape).toBe(standing.shape);
    expect(leaning.up).toBeLessThan(.85);
    expect(leaning.up).toBeGreaterThan(.1);
    const saved = createSimulationBridge(seed, { savedGame: live.saveGame() });
    expect(sample(saved, 100)).toEqual(leaning);
    expect(sample(saved, 94)).toEqual(cut);
    for (let t = 0; t < 5; t++) saved.step(100);
    const stump = sample(saved, 105);
    expect(stump.shape).not.toBe(standing.shape);
    expect(stump.resource.woodPile).toBe(3);
    expect(sample(saved, 100)).toEqual(leaning);
  } finally { models.dispose(); }
});
