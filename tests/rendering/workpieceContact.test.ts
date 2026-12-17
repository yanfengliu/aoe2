import { type BatchedMesh, Matrix4, Ray, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance';
import { unit } from './helpers/voxelUnitAnimationFixtures';

type Supply = 'tree' | 'gold-mine' | 'stone-mine';
function crew(type: Supply, id: number, x = 8.5, y = 6.75) {
  const site = unit({
    id: 77, generation: 3, kind: 'resource', layer: 'resource', entityType: type, owner: null, x: 7, y: 8,
  });
  const worker = unit({
    id, x, y, activeVerb: type === 'tree' ? 'chopping' : 'mining', workTarget: { id: 77, generation: 3 },
  });
  return { worker, site };
}

// Read actual batched triangles. A separately calculated tool position or
// an animated rock that follows the pick through the air cannot pass.
function submitted(scene: Scene, name: string) {
  const mesh = scene.getObjectByName('Foundry ' + name) as BatchedMesh;
  const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
  const matrix = mesh.getMatrixAt(0, new Matrix4());
  const position = mesh.geometry.getAttribute('position');
  const vertices = Array.from({ length: vertexCount }, (_, i) =>
    new Vector3().fromBufferAttribute(position, vertexStart + i).applyMatrix4(matrix));
  const corners = Array.from({ length: indexCount }, (_, i) =>
    vertices[mesh.geometry.index!.getX(indexStart + i) - vertexStart]!);
  return { vertices, corners, matrix };
}

function contact(tool: Vector3[], block: Vector3[]) {
  const bottom = Math.min(...tool.map(v => v.y));
  const top = Math.max(...block.map(v => v.y));
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
  const hit = new Vector3();
  let penetration = -Infinity;
  for (const point of tool) {
    if (point.y > bottom + .045) continue;
    ray.origin.set(point.x, top + 1, point.z);
    for (let i = 0; i < block.length; i += 3) {
      if (ray.intersectTriangle(block[i]!, block[i + 1]!, block[i + 2]!, false, hit)) {
        penetration = Math.max(penetration, hit.y - point.y);
      }
    }
  }
  return { penetration, clearance: bottom - top };
}

describe.each(['tree', 'gold-mine', 'stone-mine'] as const)('working a loose piece from a %s', type => {
  it.each(VILLAGER_MODELS)('puts a stationary surface under the %s stroke at both zooms', key => {
    const { worker, site } = crew(type, 3 + VILLAGER_MODELS.indexOf(key));
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const models = new WorldModels(scene);
    try {
      const [shown] = createDisplayedPositionSmoother().apply([worker, site], 16, 0);
      expect(Math.hypot(shown!.x - site.x, shown!.y - site.y)).toBeGreaterThan(1);
      adapter.createSnapshot([shown!], 0);
      const frame = adapter.modelFrame()!;
      const actor = frame.entities[0]!;
      for (const zoom of [1.2, 2.4]) {
        const view = { center: { x: worker.x, y: 0, z: worker.y }, width: 1440, height: 900, zoom };
        let first: Matrix4 | undefined;
        for (const phase of [0, .6, .98, .02]) {
          const animationState = { ...actor.animationState!, workPhase: type === 'tree' ? phase : phase / 2 };
          models.update({ ...frame, entities: [{ ...actor, animationState }] }, false, view);
          expect(models.stats().scenery).toBe(2);
          const loose = submitted(scene, 'scenery');
          first ??= loose.matrix;
          expect(loose.matrix).toEqual(first);
          const { penetration, clearance } = contact(submitted(scene, 'rigid units').vertices, loose.corners);
          if (phase === .6) expect(clearance).toBeGreaterThan(.15);
          else {
            expect(penetration).toBeGreaterThan(-.004);
            expect(penetration).toBeLessThan(.04);
          }
          expect(models.surfaces.outlines(0)).toHaveLength(2);
          expect(models.surfaces.outlines(1)).toBeUndefined();
        }
      }
    } finally { models.dispose(); }
  });
});

it('requires a visible matching generation and a settled worker beyond the main surface', () => {
  const { worker, site } = crew('gold-mine', 6);
  const models = new WorldModels(new Scene());
  try {
    const count = (target?: ProjectedEntityView, actor = worker, walking = false) => {
      const [shown] = createDisplayedPositionSmoother().apply(target ? [actor, target] : [actor], 16, 0);
      const adapter = new AoeVoxelAdapter({ models: true });
      adapter.createSnapshot([shown!], 0);
      const frame = adapter.modelFrame()!;
      const item = frame.entities[0]!;
      const animationState = walking ? { ...item.animationState!, locomotionWeight: 1 } : item.animationState;
      models.update({ ...frame, entities: [{ ...item, animationState }] });
      return models.stats().scenery;
    };
    expect(count(site)).toBe(2);
    expect(count()).toBe(1);
    expect(count({ ...site, generation: 4 })).toBe(1);
    expect(count({ ...site, isMemory: true })).toBe(1);
    expect(count({ ...site, entityType: 'tree' })).toBe(1);
    expect(count(site, worker, true)).toBe(1);
    expect(count(site, { ...worker, x: 7.1, y: 8 })).toBe(1);
  } finally { models.dispose(); }
});

it('keeps a back row clear of the front row and leaves the same spots on redraw', () => {
  const { site, worker } = crew('gold-mine', 2162);
  const row = [[.75, -1], [0, -.75], [.25, -.75], [.5, -.75], [.75, -.75], [0, -.5], [.25, -.5]];
  const villagers = row.map(([x, y], i) => ({
    ...worker, id: worker.id + 1 + i, x: site.x + x!, y: site.y + y!,
  }));
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const smoother = createDisplayedPositionSmoother();
  const read = (views: ProjectedEntityView[]) => {
    const shown = smoother.apply([...views, site], 16, 0).slice(0, row.length);
    adapter.createSnapshot(shown, 1600);
    const actors = adapter.modelFrame()!;
    models.update(actors);
    const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
    const count = shown.filter(w => Math.hypot(w.x - site.x, w.y - site.y) > .69).length;
    expect(count).toBeGreaterThanOrEqual(4);
    expect(models.stats().scenery).toBe(count + actors.entities.length);
    const blocks = Array.from({ length: count }, (_, i) => {
      const p = new Vector3().setFromMatrixPosition(batch.getMatrixAt(i, new Matrix4()));
      for (const w of shown) expect(Math.hypot(w.x + .5 - p.x, w.y + .5 - p.z)).toBeGreaterThan(.22);
      return p;
    });
    for (const [i, a] of blocks.entries()) {
      for (const b of blocks.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(.18);
    }
    return blocks.sort((a, b) => a.x - b.x);
  };
  try {
    const positions = read(villagers);
    expect(read([...villagers].reverse())).toEqual(positions);
  } finally { models.dispose(); }
});
