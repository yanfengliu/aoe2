import { describe, expect, it } from 'vitest';
import { BatchedMesh, Matrix4, Scene, Vector3 } from 'three';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import type { ProjectedEntityView, UnitType } from '../../src/game/simulation/types';
import { createVoxelSelectionController } from '../../src/input/voxelSelectionController';
import { isoToWorld } from '../../src/rendering/isometricProjection';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { findPreparedVoxelEntitiesAtIsoPoint } from '../../src/rendering/voxel/aoeVoxelHitProxy';

function sceneFor() {
  const adapter = new AoeVoxelAdapter({ models: true });
  const scene = new Scene();
  const models = new WorldModels(scene);
  function draw(entities: readonly ProjectedEntityView[], time = 0) {
    adapter.createSnapshot(entities, time);
    models.update(adapter.modelFrame());
  }
  const hits = (x: number, y: number, purpose: 'selection' | 'command') => findPreparedVoxelEntitiesAtIsoPoint(
    adapter.latestHitState()!.entities, x, y, purpose, 0, models.surfaces,
  );
  const matrix = (layer: string, slot = 0) =>
    (scene.getObjectByName('Foundry ' + layer) as BatchedMesh).getMatrixAt(slot, new Matrix4());
  const scenery = () => scene.getObjectByName('Foundry scenery') as BatchedMesh;
  return { adapter, models, draw, hits, matrix, scenery };
}

function actor(kind: 'unit' | 'resource', entityType: ProjectedEntityView['entityType']): ProjectedEntityView {
  return {
    id: 6, entityType, layer: kind, kind, x: 5, y: 5, owner: kind === 'unit' ? 1 : null,
    tint: 0x5482c6, generation: 0, footprintHeight: 1, footprintWidth: 1, size: .5, currentHp: 40, maxHp: 40,
    visualVariant: 'complete', isMemory: false, selected: false,
  };
}

describe('presented Foundry surfaces', () => {
  it('targets food on the visible bush even where a legacy stone proxy covered it', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const entities = bridge.getRenderState().entities.filter(e => e.kind !== 'tile');
    const { draw, hits, models } = sceneFor();
    draw(entities);
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => entities,
      getVoxelHitEntities: hits,
      getDrawnPolygons: () => new Map(),
      getViewIsoBounds: () => ({ minX: -720, maxX: 720, minY: -450, maxY: 450 }),
    });
    const x = -176, y = 239;
    const { cellX, cellY } = isoToWorld(x, y);
    bridge.selectEntityById(2205);
    expect(controller.issueContextCommandAtWorldPosition(cellX, cellY, x, y)).toBe(true);
    for (let i = 0; i < 20; i++) bridge.step(100);
    expect(bridge.getSelectionState().activity).toMatchObject({ verb: 'gathering', target: { type: 'food' } });
    models.dispose();
  });

  it('covers projected interiors on berries, tree and posed boar, then releases the previous slots', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const views = bridge.getRenderState().entities.filter(e => e.kind !== 'tile');
    const { draw, hits, models, adapter } = sceneFor();
    draw(views);
    // The old boar silhouette ran above the bristles. Keep the space
    // over its head clear, and check more than one point inside the coat.
    for (const purpose of ['selection', 'command'] as const) {
      expect(hits(196, 249, purpose).some(e => e.id === 2165)).toBe(false);
    }
    for (const [id, x, y] of [[2168,-176,239], [2170,-33,172], [2317,287,288], [2165,192,260], [2165,196,266]]) {
      expect(hits(x, y, 'command')[0]?.id, String(id)).toBe(id);
      expect(hits(x, y, 'selection')[0]?.id, String(id)).toBe(id);
    }
    draw(views.map(e => ({ ...e, isMemory: true })));
    expect(hits(-176, 239, 'command')).toHaveLength(0);
    draw([]);
    expect(hits(-176, 239, 'command')).toHaveLength(0);
    adapter.resetForBridgeSwap();
    expect(adapter.modelFrame()).toBeNull();
    models.dispose();
  });

  it('clears the last displayed set at a direct adapter reset', () => {
    const { adapter, models, draw } = sceneFor();
    draw([actor('unit', 'villager')]);
    adapter.resetForBridgeSwap();
    expect(adapter.modelFrame() === null).toBe(true);
    models.dispose();
  });

  it.each([actor('resource', 'boar'), actor('unit', 'knight')])('recovers smoothly on $entityType', (entity) => {
    const { draw, matrix, models } = sceneFor();
    const view = { ...entity, attackAnimation: { tick: 10, sourceX: 5, sourceY: 5, targetX: 6, targetY: 5 } };
    const pose = (ms: number) => {
      draw([view], ms);
      return matrix('actors', entity.kind === 'unit' ? 1 : 0).elements;
    };
    const impact = pose(1000);
    const last = pose(1649.999);
    const recovered = pose(1650.001);
    const delta = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    expect(delta(impact, recovered)).toBeGreaterThan(.02);
    expect(delta(last, recovered)).toBeLessThan(.0001);
    models.dispose();
  });

  const ships = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter(t => unitVisualProfile(t)?.role === 'ship');
  it.each(ships)('clears the %s silhouette with its health bar at eight headings', type => {
    const { draw, adapter, models } = sceneFor();
    const headings = new Set<number>();
    for (let direction = 0; direction < 8; direction++) {
      const angle = direction * Math.PI / 4;
      const attackAnimation = {
        tick: 10 + direction * 10, sourceX: 5, sourceY: 5, targetX: 5 + Math.sin(angle), targetY: 5 + Math.cos(angle),
      };
      draw([{ ...actor('unit', type), selected: true, attackAnimation }], attackAnimation.tick * 100);
      const item = adapter.modelFrame()!.entities[0];
      headings.add(Math.round(10 * Math.atan2(item.animationState!.directionX, item.animationState!.directionZ)));
      const crown = Math.min(...models.surfaces.outlines(0)!.flatMap(outline => outline.map(p => p.y)));
      // At x=z=5.5 the base projects to y=176. Check the lower rim of the meter.
      expect(176 - (item.visualTop + .13) * 32 * Math.sqrt(1.5), String(direction)).toBeLessThan(crown);
    }
    expect(headings.size).toBe(8);
    models.dispose();
  });

  it.each(['stone-wall', 'palisade-wall'] as const)('joins perpendicular %s runs and reacts to a missing neighbour', type => {
    const { draw, adapter, models, matrix } = sceneFor();
    const wall = { ...actor('unit', type), layer: 'building', kind: 'building' } as const;
    const right = { ...wall, id: 7, x: 6 };
    const down = { ...wall, id: 8, y: 6 };
    const extent = (index: number, axis: 'x' | 'z') => {
      const parts = adapter.latestHitState()!.entities[index].parts;
      return Math.max(...parts.map(p => axis === 'x' ? p.width : p.depth));
    };
    draw([wall, down]);
    expect(extent(0, 'z')).toBeCloseTo(1, 3);
    expect(extent(1, 'z')).toBeCloseTo(1, 3);
    const alongZ = matrix('scenery');
    expect(Math.abs(alongZ.elements[0])).toBeLessThan(.00001);
    draw([wall, down, right]);
    expect(extent(0, 'x')).toBeCloseTo(1, 3);
    expect(extent(0, 'z')).toBeCloseTo(1, 3);
    draw([wall, right]);
    expect(extent(0, 'x')).toBeCloseTo(1, 3);
    expect(extent(0, 'z')).toBeLessThan(.9);
    expect(matrix('scenery').elements[0]).toBeGreaterThan(0);
    models.dispose();
  });

  it.each(['stone-wall', 'palisade-wall'] as const)('joins diagonal %s cells only across blocked corners', type => {
    const { draw, adapter, models } = sceneFor();
    const wall = { ...actor('unit', type), layer: 'building', kind: 'building' } as const;
    const a = { ...wall, id: 7, x: 4, y: 4 };
    const b = { ...wall, id: 8, x: 6, y: 6 };
    const right = { ...wall, id: 9, x: 6 };
    const up = { ...wall, id: 10, y: 4 };
    const sizes = () => adapter.latestHitState()!.entities.map(({ parts }) => ({
      width: Math.max(...parts.map(p => p.width)),
      depth: Math.max(...parts.map(p => p.depth)),
    }));
    draw([wall, a, b]);
    for (const piece of sizes()) {
      expect(piece.width).toBeCloseTo(1, 3);
      expect(piece.depth).toBeCloseTo(1, 3);
    }
    // The same three meet around a right angle. Only the corner spans both axes.
    draw([wall, right, up]);
    expect(sizes()[0].depth).toBeCloseTo(1, 3);
    expect(sizes()[1].depth).toBeLessThan(.8);
    expect(sizes()[2].width).toBeLessThan(.8);
    // A one-cell opening stays open. Neither surviving cell should know the missing one.
    draw([a, b]);
    expect(sizes().every(({ depth }) => depth < .8)).toBe(true);
    models.dispose();
  });

  it.each(['stone-wall', 'palisade-wall', 'stone-gate', 'palisade-gate'] as const)('draws the %s across the correct pair of corners', type => {
    const { draw, scenery, models, matrix } = sceneFor();
    const wall = { ...actor('unit', type), layer: 'building', kind: 'building' } as const;
    for (const direction of [-1, 1]) {
      const link: ProjectedEntityView = { ...wall, entityType: type.startsWith('stone') ? 'stone-wall' : 'palisade-wall' };
      draw([wall, { ...link, x: 6, y: 5 + direction, id: 7 }]);
      const mesh = scenery();
      const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
      const transform = matrix('scenery');
      const pos = mesh.geometry.getAttribute('position');
      const p = new Vector3();
      let reach = 0;
      let span = 0;
      let edgeWidth = 0;
      let postTop = 0;
      for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(transform);
        const x = p.x - 5.5, z = (p.z - 5.5) * direction;
        reach = Math.max(reach, x + z);
        span = Math.max(span, Math.abs(x - z));
        if (Math.max(Math.abs(x), Math.abs(z)) > .4999) edgeWidth = Math.max(edgeWidth, Math.abs(x - z));
        if (x + z > .9999) postTop = Math.max(postTop, p.y - transform.elements[13]);
      }
      expect(reach).toBeCloseTo(1, 3);
      expect(span).toBeLessThan(type.endsWith('gate') ? .69 : .5);
      expect(postTop).toBeGreaterThan(.7);

      // Only the square corner posts meet the boundary. Clamping an
      // entire rotated mesh there had flattened the stones and stakes.
      expect(edgeWidth).toBeLessThan(type.startsWith('stone') ? .24 : .17);
      const indices = mesh.geometry.index!;
      const a = new Vector3(), b = new Vector3();
      let smallest = Infinity;
      for (let i = indexStart; i < indexStart + indexCount; i += 3) {
        p.fromBufferAttribute(pos, indices.getX(i));
        a.fromBufferAttribute(pos, indices.getX(i + 1)).sub(p);
        b.fromBufferAttribute(pos, indices.getX(i + 2)).sub(p);
        smallest = Math.min(smallest, a.cross(b).lengthSq());
      }
      expect(smallest).toBeGreaterThan(1e-18);
      expect(Number.isFinite(smallest)).toBe(true);
    }
    models.dispose();
  });

  it.each(['stone-wall', 'palisade-wall'] as const)('leaves no slit at the %s turn from a diagonal to a straight', type => {
    const { draw, scenery, models, matrix } = sceneFor();
    const post = { ...actor('unit', type), layer: 'building', kind: 'building' } as const;
    draw([post, { ...post, id: 7, x: 4 }, { ...post, id: 8, x: 6, y: 6 }, { ...post, id: 9, x: 6, y: 7 }]);
    const mesh = scenery();
    for (const slot of [0, 2]) {
      const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
      const transform = matrix('scenery', slot);
      const pos = mesh.geometry.getAttribute('position');
      const p = new Vector3();
      let top = 0;
      // A shield or rail reaching x and z separately does not bridge the corner.
      for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(transform);
        if (Math.hypot(p.x - 6, p.z - 6) < .001) top = Math.max(top, p.y - transform.elements[13]);
      }
      expect(top).toBeGreaterThan(.7);
    }
    models.dispose();
  });

  it.each(['x', 'y'] as const)('preserves team colours at the ends of different players’ runs on %s', axis => {
    const { draw, scenery, models } = sceneFor();
    const run = (owners: number[]) => owners.map((owner, index) => ({
      ...actor('unit', 'stone-wall'), layer: 'building', kind: 'building',
      x: 5, y: 6, owner, [axis]: (axis === 'x' ? 4 : 5) + index, id: 7 + index,
    } as const));
    const wearsBadge = () => {
      const mesh = scenery();
      const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(1))!;
      const dye = mesh.geometry.getAttribute('heraldry');
      for (let i = vertexStart; i < vertexStart + vertexCount; i++) if (dye.getX(i) > .5) return true;
      return false;
    };
    draw(run([1, 1, 1]));
    expect(wearsBadge()).toBe(false);
    draw(run([1, 2, 1]));
    expect(wearsBadge()).toBe(true);
    draw(run([2, 2, 1]));
    expect(wearsBadge()).toBe(true);
    draw(run([2, 2, 2]));
    expect(wearsBadge()).toBe(false);
    models.dispose();
  });

  it('varies the stone panels in long runs and keeps the pattern across a new projection', () => {
    const { draw, scenery, models } = sceneFor();
    const run = Array.from({ length: 8 }, (_, i) => ({
      ...actor('unit', 'stone-wall'), layer: 'building', kind: 'building', x: 3 + i, id: 7 + i,
    } as const));
    const pattern = () => run.map((_, i) => scenery().getGeometryIdAt(i));
    draw(run);
    const first = pattern();
    expect(new Set(first.slice(1, -1)).size).toBeGreaterThan(1);
    expect(first[0]).toBe(first.at(-1));
    draw([]);
    draw(run.map(e => ({ ...e, id: e.id + 30 })));
    expect(pattern()).toEqual(first);
    models.dispose();
  });

  it('keeps the gate aligned as adjacent wall cells appear and disappear', () => {
    const { draw, adapter, models } = sceneFor();
    const gate = { ...actor('unit', 'stone-gate'), layer: 'building', kind: 'building' } as const;
    const link = (id: number, x: number, y: number) => ({ ...gate, entityType: 'stone-wall', id, x, y } as const);
    const first = link(7, 4, 6), second = link(8, 6, 4), third = link(9, 6, 6);
    const facing = (...walls: ProjectedEntityView[]) => {
      draw([gate, ...walls]);
      return adapter.modelFrame()!.entities[0].axis;
    };
    expect(facing(first, second, third)).toBe('zx');
    expect(facing(first, second, link(10, 5, 6))).toBe('z');
    expect(facing(first, second, link(10, 6, 5))).toBe('x');
    expect(facing(third)).toBe('xz');
    expect(facing()).toBe('x');
    models.dispose();
  });

  it.each(['stone-gate', 'palisade-gate'] as const)('orients a %s door and its hit hull across the lane', type => {
    const { draw, adapter, models, matrix } = sceneFor();
    const gate = { ...actor('unit', type), layer: 'building', kind: 'building' } as const;
    const wall = { ...gate, id: 7, entityType: 'stone-wall' } as const;
    const width = () => Math.max(...adapter.latestHitState()!.entities[0].parts.map(p => p.width));
    draw([gate, { ...wall, y: 6 }]);
    expect(Math.abs(matrix('scenery').elements[0])).toBeLessThan(.00001);
    expect(width()).toBeLessThan(.95);
    draw([gate, { ...wall, x: 6 }]);
    expect(matrix('scenery').elements[0]).toBeGreaterThan(0);
    expect(width()).toBeCloseTo(1, 3);
    models.dispose();
  });

  it('takes animal and tree shadow heights from their actual geometry', () => {
    const { draw, adapter, models } = sceneFor();
    draw([actor('resource', 'tree'), { ...actor('resource', 'boar'), id: 7, wildlifeAlive: true }]);
    for (const item of adapter.modelFrame()!.entities) {
      expect(item.parts.some(p => p.surface === 'shadow')).toBe(true);
      const body = item.parts.filter(p => p.surface !== 'shadow');
      expect(body).toHaveLength(6);
      expect(body.every(p => p.key.includes('hull-'))).toBe(true);
    }
    models.dispose();
  });
});
