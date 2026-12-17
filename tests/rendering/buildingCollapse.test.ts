import { BatchedMesh, Color, Matrix4, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TPS } from '../../src/game/simulation/prototypeScenario';
import { COLLAPSE_TICKS, type ProjectedBuildingLossView } from '../../src/game/simulation/renderViewTypes';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { createAoeVoxelPresentationCoordinator } from '../../src/rendering/voxel/AoeVoxelPresentationCoordinator';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { EMPTY_VOXEL_OVERLAYS } from '../../src/rendering/voxel/aoeVoxelOverlayParts';

const tick = 81;
const impact = tick * 1000 / TPS;
const building: ProjectedEntityView = {
  id: 8, generation: 2, owner: 1, x: 14, y: 16, kind: 'building', layer: 'building', entityType: 'castle',
  footprintWidth: 4, footprintHeight: 4, tint: 0x1a4de2, size: 1, selected: false, isMemory: false,
  visualVariant: 'damaged', currentHp: 63, maxHp: 4800, architecture: 'central-european',
};
const hit: ProjectedBuildingLossView = { tick, building, push: { x: 1, y: 0 } };

function district() {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
  function draw(elapsed: number, losses: ProjectedBuildingLossView[] = [hit], views: ProjectedEntityView[] = [], playerId = 1) {
    adapter.createSnapshot(views, impact + elapsed, {
      ...EMPTY_VOXEL_OVERLAYS,
      frame: {
        seed: 'collapse', tick: tick + Math.floor(elapsed * TPS / 1000), playerId,
        mapWidth: 60, mapHeight: 36, visibleCells: [], exploredCells: [], projectiles: [],
        recentUnitDeaths: [], recentBuildingLosses: losses,
      },
    });
    models.update(adapter.modelFrame());
    const sections = [];
    const point = new Vector3();
    const attr = batch.geometry.getAttribute('position');
    const indices = batch.geometry.index!;
    for (let i = 0; i < batch.instanceCount && batch.visible; i++) {
      if (!batch.getVisibleAt(i)) continue;
      const id = batch.getGeometryIdAt(i);
      const { indexStart, indexCount } = batch.getGeometryRangeAt(id)!;
      const matrix = batch.getMatrixAt(i, new Matrix4());
      let top = -Infinity;
      for (let j = indexStart; j < indexStart + indexCount; j++) {
        point.fromBufferAttribute(attr, indices.getX(j)).applyMatrix4(matrix);
        top = Math.max(top, point.y);
      }
      sections.push({ id, matrix, indexCount, top, tint: batch.getColorAt(i, new Color()) });
    }
    return sections;
  }
  return { models, adapter, draw, batch };
}

describe('terminal building damage', () => {
  it.each([false, true])('starts on the exact visible surface, even under scaffolding (%s)', construction => {
    const { draw, models, adapter } = district();
    const view = construction ? {
      ...building, entityType: 'barracks' as const, visualVariant: 'construction' as const,
      buildProgress: 0.61, footprintWidth: 3, footprintHeight: 3,
    } : building;
    const loss = { ...hit, building: view };
    try {
      const [live] = draw(-1, [], [view]);
      const parts = draw(0, [loss]);
      expect(parts.length).toBeGreaterThan(3);
      expect(parts.reduce((n, p) => n + p.indexCount, 0)).toBe(live.indexCount);
      expect(Math.max(...parts.map(p => p.top))).toBeCloseTo(live.top, 5);
      for (const part of parts) {
        expect(part.tint).toEqual(live.tint);
        expect(part.matrix).toEqual(live.matrix);
      }
      expect(adapter.latestHitState()?.entities).toHaveLength(0);
      expect(models.stats().fires > 0).toBe(!construction);
    } finally {
      models.dispose();
    }
  });

  it('finishes a witnessed collapse after conquest while the rest of the scene stays on its last tick', () => {
    const { draw, models } = district();
    const frame = {
      seed: 'collapse', tick, playerId: 1, mapWidth: 60, mapHeight: 36,
      visibleCells: [], exploredCells: [], projectiles: [], recentUnitDeaths: [],
      recentBuildingLosses: [structuredClone(hit)],
    };
    const pictures: Array<ReturnType<typeof draw>> = [];
    const presentation = createAoeVoxelPresentationCoordinator({
      getBridge: () => ({ getRenderState: () => ({ entities: [], tick, frame }), getRenderInterpolationAlpha: () => 0 }),
      isActive: () => true, centerCameraOnWorldPosition: () => undefined,
      getPlacementPreviewState: () => null, getSelectionBoxState: () => null,
      present: (_, time, overlays) => {
        expect(time).toBe(impact);
        expect(overlays.frame?.tick).toBe(tick);
        pictures.push(draw(time - impact, overlays.frame?.recentBuildingLosses ?? []));
      },
    });
    try {
      presentation.syncFromBridge();
      const [start] = pictures;
      presentation.syncFromBridge(false, 414);
      expect(pictures).toHaveLength(2);
      expect(pictures[1]).toEqual(draw(414));
      presentation.syncFromBridge(); // manual pause
      expect(pictures).toHaveLength(2);
      const rollback = presentation.resetForBridgeSwap();
      presentation.syncFromBridge(true);
      expect(pictures.at(-1)).toEqual(start);
      rollback();
      presentation.syncFromBridge(true);
      expect(pictures.at(-1)).toEqual(pictures[1]);
      presentation.syncFromBridge(false, 1500);
      expect(pictures.at(-1)).toEqual([]);
      const finished = pictures.length;
      presentation.syncFromBridge(false, 28);
      expect(pictures).toHaveLength(finished);
      presentation.syncFromBridge(true); // zoom and selection must not revive the ruin
      expect(pictures.at(-1)).toEqual([]);
      expect(frame.recentBuildingLosses).toEqual([hit]);
    } finally {
      models.dispose();
    }
  });

  it('rotates rigid sections into the lot between ticks and reconstructs them after a seek', () => {
    const { draw, batch, models } = district();
    try {
      const start = draw(0);
      const at = draw(414);
      const next = draw(433);
      const top = (pieces: typeof at) => Math.max(...pieces.map(p => p.top));
      expect(top(next)).toBeLessThan(top(at));
      expect(top(at)).toBeLessThan(top(start));
      expect(new Set(at.map(p => p.matrix.elements.join(','))).size).toBeGreaterThan(4);
      for (const [i, p] of at.entries()) {
        expect(p.matrix.determinant()).toBeCloseTo(start[i].matrix.determinant(), 5);
        expect(p.id).toBe(start[i].id);
        const center = new Vector3(0, 0.5, 0);
        const prior = center.clone().applyMatrix4(p.matrix);
        expect(center.applyMatrix4(next[i].matrix).distanceTo(prior)).toBeLessThan(0.28);
      }
      const available = batch.unusedVertexCount;
      expect(top(draw(1150))).toBeLessThan(0.5);
      expect(models.stats().fires).toBe(0);
      expect(top(draw(1799))).toBeLessThan(0);
      expect(draw(COLLAPSE_TICKS * 1000 / TPS)).toEqual([]);
      expect(models.stats().scenery).toBe(0);
      expect(draw(-1)).toEqual([]);
      expect(draw(414)).toEqual(at);
      expect(draw(414)).toEqual(at);
      expect(models.stats().matrixWrites).toBe(0);
      expect(draw(414, [{ ...hit, push: { x: -1, y: 0 } }])).not.toEqual(at);
      expect(draw(0)).toEqual(start);
      expect(batch.unusedVertexCount).toBe(available);
    } finally {
      models.dispose();
    }
  });

  it('leaves broken masonry across the floor and loose wood on a dismantled site', () => {
    const { draw, batch, models } = district();
    const ray = new Raycaster();
    ray.ray.direction.set(0, -1, 0);
    const reach = 14;
    function heightMap(view: ProjectedEntityView) {
      const heights: number[] = [];
      for (let j = 0; j < reach; j++) for (let i = 0; i < reach; i++) {
        ray.ray.origin.set(
          view.x + (i + 0.5) * view.footprintWidth / reach, 3,
          view.y + (j + 0.5) * view.footprintHeight / reach,
        );
        heights.push(ray.intersectObject(batch, false)[0]?.point.y ?? 0);
      }
      return heights;
    }
    try {
      for (const view of [building, { ...building, entityType: 'barracks' as const, visualVariant: 'construction' as const,
        buildProgress: 0.61, footprintWidth: 3, footprintHeight: 3 }]) {
        const impacts = [{ ...hit, building: view }];
        const pieces = draw(990, impacts);
        const occupied = heightMap(view).filter(h => h > 0.12);
        expect(occupied.length, view.entityType).toBeGreaterThan(reach * reach * 0.25);
        expect(new Set(occupied.map(h => Math.round(h * 100))).size).toBeGreaterThan(8);
        expect(Math.max(...occupied)).toBeLessThan(0.55);
        expect(draw(1330, impacts).length).toBe(pieces.length);
        expect(heightMap(view).filter(h => h > 0.09).length).toBeGreaterThan(reach * reach * 0.2);
        expect(draw(990, impacts)).toEqual(pieces);
        expect(draw(990, impacts, [{ ...view, id: 99 }])).toHaveLength(1);
      }
    } finally {
      models.dispose();
    }
  });

  it('a timber house breaks into more exposed wood than stone, and a castle leaves a broken edge', () => {
    const { draw, batch, models } = district();
    const ray = new Raycaster();
    ray.ray.direction.set(0, -1, 0);
    function sample(view: ProjectedEntityView) {
      draw(1080, [{ ...hit, building: view }]);
      const finish = batch.geometry.getAttribute('finish');
      let wood = 0, stone = 0, centre = 0, edge = 0;
      const size = 20;
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const u = (i + 0.5) / size, v = (j + 0.5) / size;
        ray.ray.origin.set(view.x + u * view.footprintWidth, 3, view.y + v * view.footprintHeight);
        const surface = ray.intersectObject(batch, false)[0];
        if (!surface?.face || surface.point.y < 0.025) continue;
        const kind = finish.getX(surface.face.a);
        if (kind === Finish.wood || kind === Finish.bark) wood++;
        if (kind === Finish.stone) stone++;
        const r = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
        if (r < 0.25) centre += surface.point.y / 100;
        if (r > 0.4) edge += surface.point.y / 144;
      }
      return { wood, stone, centre, edge };
    }
    try {
      const house = sample({ ...building, entityType: 'house', maxHp: 750, footprintWidth: 2, footprintHeight: 2 });
      const castle = sample(building);
      expect(house.wood, JSON.stringify(house)).toBeGreaterThan(house.stone);
      expect(castle.stone).toBeGreaterThan(2 * castle.wood);
      expect(castle.edge, JSON.stringify(castle)).toBeLessThan(castle.centre * 0.75);
    } finally {
      models.dispose();
    }
  });

  it('shares resting geometry, respects new foundations, and releases the whole draw on reset', () => {
    const { models, draw, batch, adapter } = district();
    const other = { ...hit, building: { ...building, x: 21, id: 89 } };
    try {
      const a = draw(370);
      const available = batch.unusedVertexCount;
      const both = draw(370, [hit, other]);
      expect(both.length).toBe(a.length * 2);
      expect(both.slice(0, a.length)).toEqual(a);
      expect(batch.unusedVertexCount).toBe(available);
      const replacement = { ...building, x: 13, entityType: 'house' as const,
        footprintWidth: 2, footprintHeight: 2, generation: 3, visualVariant: 'construction' as const, buildProgress: 0.12 };
      expect(draw(370, [hit, other], [replacement])).toEqual(draw(370, [other], [replacement]));
      expect(adapter.latestHitState()?.entities).toHaveLength(1);
      models.update(null);
      expect(batch.visible).toBe(false);
      expect(models.stats().scenery).toBe(0);
    } finally {
      models.dispose();
    }
  });

  it('keeps the struck join through neighbor changes, scoped to its viewer, event and bridge', () => {
    const { draw, models, adapter } = district();
    const panel = { ...building, entityType: 'stone-wall' as const, footprintWidth: 1, footprintHeight: 1 };
    const adjacent = { ...panel, id: 18, y: panel.y + 1 };
    const corner = { ...panel, id: 19, x: panel.x - 1 };
    const loss = { building: panel, tick };
    const axis = () => adapter.modelFrame()?.falling?.[0]?.axis;
    try {
      draw(0, [loss], [adjacent]);
      expect(axis()).toBe('z');
      draw(120, [structuredClone(loss)]);
      expect(axis()).toBe('z');
      draw(220, [loss], [adjacent, corner]);
      expect(axis()).toBe('z');
      draw(310, [loss], [corner], 2);
      expect(axis()).toBe('x');
      draw(450, [{ building: { ...panel, generation: 3 }, tick }], [adjacent], 2);
      expect(axis()).toBe('z');
      draw(520, [{ building: panel, tick: tick + 5 }], [adjacent, corner], 2);
      expect(axis()).toBe('junction');
      adapter.resetForBridgeSwap();
      draw(530, [{ building: panel, tick: tick + 5 }], [], 2);
      expect(axis()).toBe('x');
    } finally {
      models.dispose();
    }
  });

  it('holds a diagonal wall on its original axis when its neighbor is also hit', () => {
    const { draw, models } = district();
    const one = { ...building, entityType: 'stone-wall' as const, footprintWidth: 1, footprintHeight: 1 };
    const two = { ...one, id: 76, x: one.x + 1, y: one.y + 1 };
    try {
      const total = (parts: ReturnType<typeof draw>) => parts.reduce((n, p) => n + p.indexCount, 0);
      const original = total(draw(-1, [], [one, two]));
      expect(original).toBeGreaterThan(0);
      expect(total(draw(0, [{ building: one, tick }, { building: two, tick }]))).toBe(original);
    } finally {
      models.dispose();
    }
  });
});
