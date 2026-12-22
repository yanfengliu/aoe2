import { describe, expect, it, vi } from 'vitest';
import {
  AlwaysStencilFunc, BatchedMesh, InstancedMesh, Camera, EqualDepth, EqualStencilFunc,
  GreaterDepth, Group, LessEqualDepth, Matrix4, type WebGLRenderer,
  type Mesh, type InstancedBufferGeometry, MeshLambertMaterial, ReplaceStencilOp, Scene, Vector4, ZeroStencilOp,
} from 'three';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

function entity(id: number, type: ProjectedEntityView['entityType'], layer: 'unit' | 'resource' | 'building'): ProjectedEntityView {
  return {
    id, entityType: type, layer, kind: layer, x: id, y: 2, owner: layer === 'resource' ? null : 1,
    tint: 0x5482c6, generation: 0, footprintHeight: layer === 'building' ? 2 : 1,
    footprintWidth: layer === 'building' ? 2 : 1, size: .5, currentHp: 40, maxHp: 40,
    visualVariant: 'complete', isMemory: false, selected: false,
  };
}

function sampleWork(id: number, activeVerb: 'foraging' | 'gathering' | 'mining' | 'chopping') {
  const adapter = new AoeVoxelAdapter({ models: true });
  const models = new WorldModels(new Scene());
  adapter.createSnapshot([{ ...entity(id, 'villager', 'unit'), activeVerb }], 0);
  const frame = adapter.modelFrame()!;
  const worker = frame.entities[0];
  const result = Array.from({ length: 20 }, (_, i) => {
    const animationState = { ...worker.animationState!, workPhase: i / 20, directionX: 0, directionZ: 1 };
    models.update({ ...frame, entities: [{ ...worker, animationState }] });
    const socket = (part: string) => models.inspectMatrix(worker.identity, 'model-' + part)!;
    return { head: socket('head')[13], hand: socket('hand'), left: socket('left-hand') };
  });
  models.dispose();
  return result;
}

describe('game scene models', () => {
  it('keeps a pick in hand through a stationary one-tick delivery, then releases it', () => {
    const scene = createDisplayedPositionSmoother();
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(new Scene());
    const miner = entity(8, 'villager', 'unit');
    const gold = { ...entity(9, 'gold-mine', 'resource'), x: 7, y: 3 };
    const at = (tick: number, active: boolean, time: number) => {
      const current = active ? {
        ...miner, activeVerb: 'mining' as const, workTarget: { id: gold.id, generation: 0 },
      } : miner;
      const shown = scene.apply([current, gold], tick, 0);
      adapter.createSnapshot(shown, time);
      const frame = adapter.modelFrame()!;
      models.update(frame);
      const actor = frame.entities[0]!;
      expect(shown[0]!.activeVerb).toBe(current.activeVerb);
      const hand = models.inspectMatrix(actor.identity, 'model-hand');
      expect(hand).toHaveLength(16);
      return { tools: models.surfaces.outlines(0)!.length, scenery: models.stats().scenery, hand, phase: actor.animationState!.workPhase };
    };
    try {
      // The unbonused pick swings twice per 2600 ms. Stop 10 ms before its next
      // wrap and cross the wrap while stationary. Merely checking the
      // activity flag misses a moving skeleton with a tool still attached.
      const initial = at(20, true, 0);
      const wrap = (2 - (initial.phase * 2) % 1) * 1300;
      const mining = at(21, true, wrap - 10);
      expect(at(22, false, wrap + 5)).toEqual(mining);
      expect(at(22, false, wrap + 5)).toEqual(mining);
      expect(at(22, false, wrap + 75)).toEqual(mining);
      const resumed = at(23, true, wrap + 110);
      expect(resumed.tools).toBe(mining.tools);
      expect(resumed.hand).not.toEqual(mining.hand);
      expect(at(24, false, wrap + 210)).toEqual(resumed);
      // The original deposit and the worker contact. There is no extra nugget.
      expect(mining).toMatchObject({ tools: 2, scenery: 2 });
      expect(at(25, false, wrap + 310)).toMatchObject({ tools: 1, scenery: 1 });
      expect(at(22, false, wrap + 5)).toMatchObject({ tools: 1, scenery: 1 });
    } finally {
      models.dispose();
    }
  });

  it('lets a hunter recover before reaching for food, including the tool and both hands', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(new Scene());
    const hunter = entity(8, 'villager', 'unit');
    const hit = { tick: 49, sourceX: 8, sourceY: 2, targetX: 8, targetY: 3 };
    const pose = (t: number, harvesting: boolean, recovering: boolean) => {
      adapter.createSnapshot([{
        ...hunter,
        ...(harvesting ? { activeVerb: 'foraging' as const } : {}),
        ...(recovering ? { attackAnimation: hit } : {}),
      }], 4900 + t);
      const frame = adapter.modelFrame()!;
      models.update(frame);
      const id = frame.entities[0].identity;
      return {
        tools: models.stats().scenery,
        hand: models.inspectMatrix(id, 'model-hand'),
        left: models.inspectMatrix(id, 'model-left-hand'),
      };
    };
    const recovery = pose(500, false, true);
    expect(recovery.hand).not.toBeNull();
    expect(recovery.tools).toBe(0);
    expect(pose(500, true, true)).toEqual(recovery);
    const picking = pose(700, true, true);
    expect(picking.tools).toBe(1);
    expect(picking.hand).not.toEqual(recovery.hand);
    expect(picking).toEqual(pose(700, true, false));
    models.dispose();
  });

  it.each([8, 9, 10])('keeps the basket low and reaches with the free hand for villager %i', (id) => {
    for (const verb of ['foraging', 'gathering'] as const) {
      const hands = sampleWork(id, verb);
      const basket = hands.map(sample => sample.hand);
      expect(Math.max(...basket.map(m => m[13] / hands[0].head))).toBeLessThan(0.74);
      expect(Math.min(...basket.map(m => m[5] / Math.hypot(m[4], m[5], m[6])))).toBeGreaterThan(0.94);
      const reach = hands.map(sample => sample.left[14]);
      expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(hands[0].head * 0.12);
    }
  });

  it.each([8, 9, 10])('plays two shallower mining strokes per chopping cycle for villager %i', (id) => {
    const heights = (verb: 'mining' | 'chopping') =>
      sampleWork(id, verb).map(sample => (id === 10 ? sample.left : sample.hand)[13]);
    const pick = heights('mining');
    const axe = heights('chopping');
    const range = (y: number[]) => Math.max(...y) - Math.min(...y);
    expect(range(pick) / range(axe)).toBeGreaterThan(.42);
    expect(range(pick) / range(axe)).toBeLessThan(.78);
    expect(pick.slice(0, 10)).toEqual(pick.slice(10));
    expect(axe.slice(0, 10)).not.toEqual(axe.slice(10));
  });
  it('only submits proxies for interaction and keeps the ground contact and damage cues', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const view = { ...entity(8, 'house', 'building'), visualVariant: 'damaged' as const, currentHp: 4 };
    const frame = adapter.createSnapshot([view]);
    const keys = frame.batches.flatMap(b => [...b.instanceKeys]);
    expect(keys.some(k => k.includes('shadow'))).toBe(true);
    // Fire should break the roof line, not sit under the packed mesh.
    expect(keys.some(k => k.includes('flame'))).toBe(false);
    const models = new WorldModels(new Scene());
    models.update(adapter.modelFrame());
    expect(models.stats().fires).toBe(2);
    const smoke = models.stats().scenery;
    expect(smoke).toBeGreaterThanOrEqual(7);
    adapter.createSnapshot([view], 275);
    models.update(adapter.modelFrame());
    expect(models.stats().matrixWrites).toBeGreaterThanOrEqual(6);
    expect(adapter.latestHitState()!.entities[0]!.parts.length).toBeGreaterThan(2);
    adapter.createSnapshot([{ ...view, isMemory: true }], 550);
    models.update(adapter.modelFrame());
    expect(models.stats().fires).toBe(0);
    models.dispose();
    expect(keys.some(k => k.includes('roof'))).toBe(false);
    expect(adapter.latestHitState()!.entities[0]!.parts).toHaveLength(0);
    expect(adapter.modelFrame()!.entities[0]!.entity.isMemory).toBe(true);
  });

  it('keeps smoke translucent and out of the depth buffer as each plume rises and fades', () => {
    const scene = new Scene();
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(scene);
    const house = { ...entity(8, 'house', 'building'), visualVariant: 'damaged' as const, currentHp: 4 };
    const sample = (t: number) => {
      adapter.createSnapshot([house], t);
      models.update(adapter.modelFrame());
      const vapor = scene.getObjectByName('Foundry smoke') as InstancedMesh;
      expect(vapor?.visible).toBe(true);
      expect(vapor.material).toMatchObject({ transparent: true, depthWrite: false, depthTest: true });
      // The volume shader measures projected distance from the local
      // origin. A grounded puff would cut off at its lower silhouette.
      vapor.geometry.computeBoundingBox();
      const box = vapor.geometry.boundingBox!;
      expect(box.min.clone().add(box.max).length()).toBeLessThan(1e-5);
      expect(vapor.castShadow).toBe(false);
      expect(vapor.renderOrder).toBeLessThan(scene.getObjectByName('Foundry markers')!.renderOrder);
      return Array.from({ length: vapor.count }, (_, i) => {
        const dye = new Vector4().fromArray(vapor.geometry.getAttribute('color').array, i * 4);
        const alpha = dye.w;
        const matrix = new Matrix4();
        vapor.getMatrixAt(i, matrix);
        const y = matrix.elements[13];
        return { alpha, y, ember: dye.x > .83 && dye.y > .22 };
      });
    };
    const first = sample(0);
    expect(first.length).toBeGreaterThanOrEqual(4);
    expect(first.some(p => p.ember)).toBe(true);
    expect(first.some(p => !p.ember)).toBe(true);
    const later = sample(90);
    expect(later.some(({ alpha, y }, i) => y > first[i].y && alpha < first[i].alpha)).toBe(true);
    for (const { alpha } of [...first, ...later]) {
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThan(.8);
    }
    expect(sample(0)).toEqual(first);
    adapter.createSnapshot([{ ...house, isMemory: true }], 110);
    models.update(adapter.modelFrame());
    expect(scene.getObjectByName('Foundry smoke')!.visible).toBe(false);
    models.dispose();
    expect(scene.getObjectByName('Foundry smoke')).toBeUndefined();
  });

  it('renders the witnessed falls with the live models, with no duplicate bodies or extra targets', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(new Scene());
    const deaths = (['villager', 'scout', 'transport-ship'] as const).map((unitType, id) => ({
      id, unitType, x: 3.5 + 2 * id, y: 2.5, owner: 1, tint: 0x123456, tick: 120, size: .5, witnessedBy: [1],
    }));
    const draw = (tick: number, recentUnitDeaths = deaths) => {
      const render = adapter.createSnapshot([], tick * 100, {
        frame: {
          tick, playerId: 1, seed: 'falls', mapWidth: 10, mapHeight: 10,
          visibleCells: [], exploredCells: [], projectiles: [], recentUnitDeaths,
        },
        selectionPreviewEntityIds: [], placementPreview: null,
      });
      const keys = render.batches.flatMap(b => [...b.instanceKeys]);
      expect(keys.some(k => k.startsWith('ui:death:'))).toBe(false);
      models.update(adapter.modelFrame());
      expect(adapter.latestHitState()!.entities).toHaveLength(0);
      return models.stats();
    };
    expect(draw(120)).toMatchObject({ actors: 3, scenery: 1, falls: 3 });
    expect(draw(124).matrixWrites).toBe(4);
    expect(draw(124).matrixWrites).toBe(0);
    expect(draw(124, [])).toMatchObject({ actors: 0, scenery: 0, falls: 0 });
    expect(draw(131)).toMatchObject({ actors: 0, scenery: 0, falls: 0 });
    models.dispose();
  });

  it('submits each highlight and meter once and drops old or remembered marks', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const models = new WorldModels(scene);
    const villager = { ...entity(4, 'villager', 'unit'), selected: true, currentHp: 10 };
    const house = { ...entity(8, 'house', 'building'), selected: true };
    const scout = entity(12, 'scout', 'unit');
    const tree = { ...entity(14, 'tree', 'resource'), isMemory: true, selected: true, currentHp: 8 };
    function render(views: readonly ProjectedEntityView[], ids: number[] = []) {
      const shot = adapter.createSnapshot(views, 0, {
        frame: null, placementPreview: null, selectionPreviewEntityIds: ids,
      });
      models.update(adapter.modelFrame(), true);
      const old = shot.batches.flatMap(b => [...b.instanceKeys]).filter(k => /^ui:(selection|health):/.test(k));
      expect(old).toEqual([]);
      return scene.getObjectByName('Foundry markers') as Mesh<InstancedBufferGeometry>;
    }
    const layer = render([villager, house, scout, tree], [12, 14]);
    expect(layer.visible).toBe(true);
    expect(layer.geometry.instanceCount).toBe(5); // two selected, two meters, one preview
    const origins = layer.geometry.getAttribute('anchor');
    const params = layer.geometry.getAttribute('marker');
    expect([origins.getX(0), origins.getZ(0)]).toEqual([4.5, 2.5]);
    expect(origins.getY(1)).toBeGreaterThan(origins.getY(0));
    expect(params.getW(1)).toBeCloseTo(.25);
    expect([origins.getX(2), origins.getZ(2)]).toEqual([9, 3]);
    expect(params.getW(3)).toBe(1);
    expect(params.getW(4)).not.toBe(params.getW(0));
    const rings = scene.getObjectByName('Ground rings') as Mesh<InstancedBufferGeometry>;
    expect(rings.visible).toBe(false);
    const frame = adapter.modelFrame();
    models.update(frame, false);
    expect(rings.visible).toBe(true);
    expect(rings.renderOrder).toBeLessThan(0);
    expect(layer.renderOrder).toBeGreaterThan(0);
    expect(rings.geometry.instanceCount).toBe(3);
    expect(layer.geometry.instanceCount).toBe(2);
    expect(layer.geometry.getAttribute('marker').getW(0)).toBeCloseTo(.25);
    models.update(frame, true);
    expect(rings.visible).toBe(false);
    expect(layer.geometry.instanceCount).toBe(5);
    expect(render([{ ...villager, selected: false }]).geometry.instanceCount).toBe(1);
    expect(render([scout, tree]).visible).toBe(false);
    const many = Array.from({ length: 121 }, (_, i) => ({ ...villager, id: i + 1, x: i + 2 }));
    const grown = render(many);
    expect(grown.geometry.instanceCount).toBe(242);
    expect(grown.geometry.getAttribute('anchor').getX(241)).toBeCloseTo(122.5);
    models.update(null);
    expect(grown.visible).toBe(false);
    models.dispose();
    expect(scene.getObjectByName('Foundry markers')).toBeUndefined();
    expect(scene.getObjectByName('Ground rings')).toBeUndefined();
  });

  it('projects the voxel meter straight across the screen and fills from the left edge', () => {
    const adapter = new AoeVoxelAdapter();
    const unit = { ...entity(4, 'villager', 'unit'), selected: true, currentHp: 10 };
    const snapshot = adapter.createSnapshot([unit]);
    const matrix = (suffix: string) => {
      const key = 'ui:health:4:0:' + suffix;
      const batch = snapshot.batches.find(b => b.instanceKeys.includes(key))!;
      return new Matrix4().fromArray(batch.matrices, batch.instanceKeys.indexOf(key) * 16).elements;
    };
    const base = matrix('background');
    const fill = matrix('fill');
    expect(base[0] + base[2]).toBeCloseTo(0, 5);
    expect(fill[0] + fill[2]).toBeCloseTo(0, 5);
    expect(fill[12] - fill[14]).toBeLessThan(base[12] - base[14]);
    // Both the base and its shorter foreground sit at the same screen y.
    const y = (m: typeof base) => (m[12] + m[14]) * 16 - m[13] * 32 * Math.sqrt(1.5);
    expect(y(fill)).toBeCloseTo(y(base), 4);
  });

  it('uses the actual roof bands for picking and stays clear of the silhouette above them', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const house = { ...entity(5, 'house', 'building'), selected: true };
    const town = { ...entity(11, 'town-center', 'building'), footprintWidth: 4, footprintHeight: 4 };
    adapter.createSnapshot([house, town]);
    const hits = adapter.latestHitState()!;
    const tops = hits.entities.map(e => Math.max(...e.parts.map(p => p.centerY + p.height / 2)));
    // Lot (5, 2) picks the two-storey gable.
    expect(tops[0]).toBeCloseTo(2.5, 2);
    expect(tops[1]).toBeCloseTo(4.32, 2);
    for (const { parts } of hits.entities) {
      expect(parts.every(p => p.key.includes('hull-'))).toBe(true);
      expect(parts.at(-1)!.width).toBeLessThan(parts[1]!.width);
    }
  });

  it('draws the visible roster in a bounded number of scene objects and removes expired identities', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const models = new WorldModels(scene);
    const views = [entity(1, 'scout', 'unit'), entity(2, 'villager', 'unit'), entity(3, 'sheep', 'resource'),
      entity(5, 'tree', 'resource'), entity(6, 'mill', 'building')];
    adapter.createSnapshot(views, 15);
    models.update(adapter.modelFrame());
    expect(models.stats().actors).toBe(4); // horse and rider have independent rigs
    const { animatedJoints, poseUpdates } = models.stats();
    expect(animatedJoints).toBeGreaterThan(60);
    expect(poseUpdates).toBe(animatedJoints);
    models.update(adapter.modelFrame());
    expect(models.stats().poseUpdates).toBe(poseUpdates);
    expect(models.stats().scenery).toBe(3); // tree, mill, turning sails
    expect(scene.children.filter(c => c.visible)).toHaveLength(2);
    const batch = scene.children.find(o => o.name === 'Foundry scenery') as BatchedMesh;
    const first = batch.getMatrixAt(2, new Matrix4());
    adapter.createSnapshot(views, 15);
    models.update(adapter.modelFrame());
    expect(batch.getMatrixAt(2, new Matrix4())).toEqual(first);
    adapter.createSnapshot(views.slice(3), 1000);
    models.update(adapter.modelFrame());
    expect(batch.getMatrixAt(2, new Matrix4())).not.toEqual(first);
    expect(models.stats().actors).toBe(0);
    expect(models.stats().animatedJoints).toBe(0);
    models.update(null);
    expect(models.stats().scenery).toBe(0);
    models.dispose();
    expect(scene.children).toEqual([]);
  });

  it.each(['battering-ram', 'galley', 'war-wagon', 'archer', 'villager'] as const)(
    'keeps visible %s parts pickable and clear of hidden units', type => {
      const adapter = new AoeVoxelAdapter({ models: true });
      const scene = new Scene();
      const models = new WorldModels(scene);
      const unit = entity(3, type, 'unit');
      if (type === 'villager') unit.activeVerb = 'building';
      adapter.createSnapshot([unit]);
      models.update(adapter.modelFrame());
      const visible = scene.children.filter(c => c.visible && c.castShadow);
      // The archer's gear deforms with the body. The builder's mallet
      // and vehicles are separate meshes driven by rigid transforms.
      expect(visible.some(c => c.name === (type === 'archer' ? 'Foundry actors' : 'Foundry rigid units'))).toBe(true);
      for (const mesh of visible) {
        expect((mesh as BatchedMesh).material).toMatchObject({ stencilWrite: true, stencilRef: 0 });
      }
      expect(models.surfaces.outlines(0)?.length).toBeGreaterThan(0);
      expect(models.stats().silhouettes).toBe(0);
      models.dispose();
    },
  );

  it('blends only the nearest remembered surface and releases its depth material', () => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    const adapter = new AoeVoxelAdapter({ models: true });
    adapter.createSnapshot([{ ...entity(10, 'house', 'building'), isMemory: true }]);
    models.update(adapter.modelFrame());
    const mesh = scene.getObjectByName('Foundry memory');
    if (!(mesh instanceof BatchedMesh) || !(mesh.material instanceof MeshLambertMaterial)) {
      throw new Error('Missing remembered house');
    }
    expect(mesh.visible).toBe(true);
    const color = mesh.material;
    expect(color).toMatchObject({ transparent: true, depthWrite: false, depthFunc: EqualDepth });
    expect(color.opacity).toBeGreaterThan(0);
    expect(color.opacity).toBeLessThan(1);

    const draw = vi.fn<WebGLRenderer['renderBufferDirect']>();
    const renderer = { renderBufferDirect: draw } as unknown as WebGLRenderer;
    const camera = new Camera();
    color.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh, new Group());
    expect(draw).toHaveBeenCalledTimes(1);
    const [eye, target, buffer, depth, batch, range] = draw.mock.calls[0]!;
    expect(eye).toBe(camera);
    expect(target).toBe(scene);
    expect(buffer).toBe(mesh.geometry);
    expect(batch).toBe(mesh);
    expect(range).toEqual(mesh.geometry.drawRange);
    expect(depth).toMatchObject({
      colorWrite: false, depthWrite: true, depthFunc: LessEqualDepth, stencilWrite: false,
    });
    expect(depth.customProgramCacheKey()).toBe(color.customProgramCacheKey());
    const disposed = vi.fn();
    depth.addEventListener('dispose', disposed);
    models.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  });

  it('allows at most one owner tint per covering sample and protects visible characters', () => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    const material = (name: string) => {
      const batch = scene.getObjectByName('Foundry ' + name);
      if (!(batch instanceof BatchedMesh) || !(batch.material instanceof MeshLambertMaterial)) {
        throw new Error('Missing model material for ' + name);
      }
      return batch.material;
    };
    expect(material('scenery')).toMatchObject({
      stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp,
    });
    expect(material('actors')).toMatchObject({
      stencilWrite: true, stencilRef: 0, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp,
    });
    expect(material('silhouettes')).toMatchObject({
      transparent: true, depthWrite: false, depthFunc: GreaterDepth,
      stencilWrite: true, stencilRef: 1, stencilFunc: EqualStencilFunc, stencilZPass: ZeroStencilOp,
    });
    expect(material('memory').stencilWrite).toBe(false);
    expect(material('preview').stencilWrite).toBe(false);
    models.dispose();
  });

  it('shows covered actors in their actual posed shape and never exposes fogged units', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(new Scene());
    const hall = { ...entity(5, 'town-center', 'building'), x: 4, y: 4, footprintWidth: 4, footprintHeight: 4 };
    const unit = { ...entity(3, 'villager', 'unit'), x: 3.65, y: 3.65 };
    const snapshot = adapter.createSnapshot([hall, unit]);
    expect(adapter.latestOccludedUnits().map(e => e.id)).toEqual([unit.id]);
    expect(snapshot.batches.flatMap(b => [...b.instanceKeys]).some(k => k.startsWith('ui:occlusion'))).toBe(false);
    models.update(adapter.modelFrame());
    expect(models.stats().silhouettes).toBe(1);
    adapter.createSnapshot([hall]);
    models.update(adapter.modelFrame());
    expect(models.stats().silhouettes).toBe(0);
    models.dispose();
  });

  it('separates simulated motion from wall time and preserves slots when the pose texture grows', () => {
    const atlas = new PoseAtlas(1);
    const rig = decodeArtwork(artwork.villager).rig!;
    atlas.write(0, rig, .24, .56, 1, 0, 0, false);
    const row = atlas.data.slice(0, rig.joints * 12);
    expect(row.every(Number.isFinite)).toBe(true);
    atlas.write(1, rig, .2, .19, 1, 0, 0, false);
    expect(atlas.data.slice(0, row.length)).toEqual(row);
    atlas.write(0, rig, .69, .56, 1, 0, 0, false);
    expect(atlas.data.slice(0, row.length)).toEqual(row);
    atlas.write(0, rig, .69, .88, 1, 0, 0, false);
    expect(atlas.data.slice(0, row.length)).not.toEqual(row);
    atlas.dispose();
  });
});
