// @vitest-environment jsdom

import { Matrix4 } from 'three';
import type { BatchedMesh, BufferGeometry, Mesh, MeshLambertMaterial } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThreeRenderRuntimeOptions } from 'voxel/three';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { worldToIso } from '../../src/rendering/isometricProjection';
import { AoeVoxelWorldRenderer } from '../../src/rendering/voxel/AoeVoxelWorldRenderer';
import { voxelEntityHitRegions } from '../../src/rendering/voxel/aoeVoxelHitProxy';
import type { DeGroundUniforms } from '../../src/rendering/voxel/aoeDeGroundShader';
import { SWELL } from '../../src/rendering/voxel/seaState';
import { FakeRuntime, terrain } from './helpers/fakeVoxelRuntime';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('AoeVoxelWorldRenderer', () => {
  it('reuses a still frame only until the next handoff, pan, zoom, resize or recovery', () => {
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'), width: 320, height: 200, createRuntime: () => runtime,
    });
    const camera = {
      scrollX: 0, scrollY: 0, zoom: 1, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    };
    const paint = () => renderer.frame(camera, 16, 'if-needed');
    const once = () => {
      const before = renderer.state().framesDrawn;
      paint();
      paint();
      expect(renderer.state().framesDrawn).toBe(before + 1);
      expect(renderer.isInteractionReady()).toBe(true);
    };
    try {
      renderer.present([terrain()], 0);
      once();
      camera.viewX += 1;
      once();
      camera.zoom = 1.25;
      once();
      camera.height = 210;
      once();
      expect(runtime.resize).toHaveBeenLastCalledWith(320, 210, expect.any(Number));
      renderer.present([terrain()], 0);
      // A visual no-op can advance both watermarks before the hit state is handed over.
      runtime.presentedRevision = runtime.accepted.at(-1)!.revision;
      expect(renderer.isInteractionReady()).toBe(false);
      once();
      renderer.canvas.dispatchEvent(new Event('webglcontextrestored'));
      once();
      const swap = renderer.beginBridgeSwap();
      swap.rollback();
      once();
      const count = renderer.state().framesDrawn;
      renderer.frame(camera, 0);
      renderer.frame(camera, 0);
      expect(renderer.state().framesDrawn).toBe(count + 2);
      renderer.requestFrame();
      once();
    } finally { renderer.dispose(); }
  });

  it('keeps injected runtimes isolated from the retained terrain arrays', () => {
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'), width: 320, height: 200, createRuntime: () => runtime,
    });
    try {
      const ground = Array.from({ length: 96 }, (_, i) => ({ ...terrain(), id: i + 1, x: i % 12, y: Math.floor(i / 12) }));
      renderer.present(ground, 0);
      const first = runtime.accepted[0]!;
      const batch = first.batches.find(row => row.key.includes('terrain-facet'))!;
      expect(batch.matrices.length).toBeGreaterThan(0);
      const original = batch.matrices.slice();
      batch.matrices.fill(937);
      renderer.present(ground, 100);
      expect(runtime.accepted[1]!.batches.find(row => row.key === batch.key)!.matrices).toEqual(original);
    } finally { renderer.dispose(); }
  });

  it('draws and picks a ship at sea when a scene has no terrain data yet', () => {
    const runtime = new FakeRuntime();
    let rigid: BatchedMesh;
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'), width: 320, height: 200,
      createRuntime: options => {
        rigid = options.scene!.getObjectByName('Foundry rigid units') as BatchedMesh;
        return runtime;
      },
    });
    const ship: ProjectedEntityView = {
      ...terrain(), id: 73, kind: 'unit', layer: 'unit', entityType: 'trade-cog',
      x: 2, y: 2, owner: 1, visualVariant: 'complete', currentHp: 40, maxHp: 40,
    };
    const camera = {
      scrollX: 0, scrollY: 0, zoom: 1, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    };
    try {
      renderer.present([ship], 250);
      renderer.frame(camera, 0);
      const model = new Matrix4();
      expect(rigid!.getVisibleAt(0)).toBe(true);
      rigid!.getMatrixAt(0, model);
      expect(model.elements.every(Number.isFinite)).toBe(true);
      const shapes = renderer.presentedHitPolygons(new Set([ship.id])).get(ship.id)!;
      expect(shapes.length).toBeGreaterThan(0);
      expect(shapes.every(poly => poly.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)))).toBe(true);
    } finally { renderer.dispose(); }
  });

  it('presents the wave field at displayed time after seeks, swaps and rewinds', () => {
    const runtime = new FakeRuntime();
    let uniforms: DeGroundUniforms;
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'), width: 320, height: 200,
      createRuntime: options => {
        const ground = options.scene!.getObjectByName('aoe2-de-ground') as Mesh<BufferGeometry, MeshLambertMaterial>;
        uniforms = ground.material.userData.deGroundUniforms as DeGroundUniforms;
        return runtime;
      },
    });
    const camera = {
      scrollX: 0, scrollY: 0, zoom: 1, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    };
    const pond: ProjectedEntityView[] = Array.from({ length: 96 }, (_, n) => ({
      ...terrain(), entityType: 'water', id: n + 1, x: n % 12, y: Math.floor(n / 12),
    }));
    const draw = (ms: number) => {
      renderer.present(pond, ms);
      renderer.frame(camera, 16);
      const now = runtime.frame.mock.calls.at(-1)![0].nowMs;
      return { now, radians: uniforms.deWavePhase.value.toArray(), drift: uniforms.deDrift.value.toArray() };
    };
    try {
      const opening = draw(0);
      const later = draw(614_090.75);
      expect(later.now).toBe(614_090.75);
      expect(later.radians).not.toEqual(opening.radians);
      renderer.resetForBridgeSwap();
      const check = (time: number) => {
        const view = draw(time);
        expect(view.now).toBeGreaterThanOrEqual(later.now);
        for (const [i, phase] of view.radians.entries()) {
          const expected = opening.radians[i]! - time * .001 * SWELL[i]!.omega;
          expect(Math.cos(phase)).toBeCloseTo(Math.cos(expected), 5);
          expect(Math.sin(phase)).toBeCloseTo(Math.sin(expected), 5);
        }
        return view;
      };
      const seek = check(1_234);
      check(1_275);
      check(1_200);
      expect(check(1_234).drift).toEqual(seek.drift);
      renderer.resetForBridgeSwap();
      check(8_640_132);
    } finally {
      renderer.dispose();
    }
  });

  it('freezes Voxel ambient animation time while simulation display time is paused', () => {
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'),
      width: 320,
      height: 200,
      createRuntime: () => runtime,
    });
    const camera = {
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
      width: 320,
      height: 200,
      viewX: 0,
      viewY: 0,
      viewWidth: 320,
      viewHeight: 200,
      viewCorners: [],
    };

    renderer.present([terrain()], 500);
    renderer.frame(camera, 16);
    renderer.frame(camera, 1_000);
    expect(runtime.frame.mock.calls.map(([context]) => context.nowMs)).toEqual([500, 500]);

    renderer.resetForBridgeSwap();
    renderer.present([terrain()], 150);
    renderer.frame(camera, 16);
    expect(runtime.frame.mock.calls.at(-1)?.[0].nowMs).toBe(500);
    renderer.present([terrain()], 175);
    renderer.frame(camera, 16);
    expect(runtime.frame.mock.calls.at(-1)?.[0].nowMs).toBe(525);
  });

  it('owns one world canvas and drives snapshot, camera, frame, reset, and teardown', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const runtime = new FakeRuntime();
    let runtimeOptions: ThreeRenderRuntimeOptions | undefined;
    const renderer = new AoeVoxelWorldRenderer({
      host,
      width: 800,
      height: 600,
      pixelRatio: 1,
      createRuntime: (options) => {
        runtimeOptions = options;
        return runtime;
      },
    });

    expect(host.querySelectorAll('.voxel-world-canvas')).toHaveLength(1);
    expect(runtimeOptions?.canvas).toBe(host.querySelector('.voxel-world-canvas'));
    expect(runtimeOptions?.rendererParameters).toMatchObject({
      alpha: true,
      antialias: true,
      stencil: true,
    });
    expect(runtimeOptions?.daylight).toEqual({
      skyColor: 0xcfe7f1,
      groundColor: 0x4a3826,
      fillIntensity: 1.45,
      sunColor: 0xffdfa3,
      sunIntensity: 2.65,
      sunOffset: { x: -22, y: 36, z: -18 },
    });
    expect(runtimeOptions?.rendererParameters).not.toHaveProperty('preserveDrawingBuffer');

    renderer.present([terrain()], 0);
    const firstEpoch = runtime.accepted[0]!.descriptor.epoch;
    renderer.frame({
      scrollX: -400,
      scrollY: -300,
      zoom: 1,
      width: 800,
      height: 600,
      viewX: -400,
      viewY: -300,
      viewWidth: 800,
      viewHeight: 600,
      viewCorners: [],
    }, 16);

    expect(runtime.setView).toHaveBeenCalledWith({ x: 0, y: 0, z: 0 }, 1);
    expect(runtime.frame).toHaveBeenCalledWith({ nowMs: 0, deltaMs: 16, frameIndex: 0 });

    renderer.resetForBridgeSwap();
    renderer.present([terrain()], 100);
    expect(runtime.accepted[1]!.descriptor.epoch).not.toBe(firstEpoch);
    expect(runtime.accepted[1]!.revision).toBe(1);

    renderer.dispose();
    renderer.dispose();
    expect(runtime.dispose).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.voxel-world-canvas')).toBeNull();
  });

  it('captures the voxel world directly without a Canvas2D composite path', () => {
    const host = document.createElement('div');
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host,
      width: 320,
      height: 200,
      createRuntime: () => runtime,
    });
    const capture = renderer.captureWorld();

    expect(capture).toMatchObject({
      dataUrl: 'data:image/png;base64,fake',
      width: 320,
      height: 200,
    });
    expect(runtime.capture).toHaveBeenCalledTimes(1);
    expect('captureComposite' in renderer).toBe(false);
  });

  it('presents the pending overlay in the restoration callback after a map change during device loss', () => {
    const runtime = new FakeRuntime();
    const host = document.createElement('div');
    const renderer = new AoeVoxelWorldRenderer({ host, width: 320, height: 200, createRuntime: () => runtime });
    const camera = {
      scrollX: 0, scrollY: 0, zoom: 1.2, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    };
    renderer.present([terrain()], 0);
    renderer.frame(camera, 16);
    const oldEpoch = runtime.presentedEpoch;
    runtime.state = 'lost';
    renderer.resetForBridgeSwap();
    renderer.present([terrain()], 120);
    renderer.frame(camera, 16);
    expect(renderer.isInteractionReady()).toBe(false);

    // The runtime rebuilds the previous overlay first, then accepts a
    // normal frame. No time should pass between the two draws.
    // Public metrics report 'lost' until the restoration frame succeeds.
    runtime.frame.mockImplementationOnce(() => { runtime.state = 'running'; });
    host.querySelector('canvas')!.dispatchEvent(new Event('webglcontextrestored'));
    renderer.frame(camera, 16);
    expect(runtime.presentedEpoch).not.toBe(oldEpoch);
    expect(renderer.isInteractionReady()).toBe(true);
    expect(runtime.frame).toHaveBeenCalledTimes(4);
    const draws = runtime.frame.mock.calls.slice(-2).map(([frame]) => frame);
    expect(draws[1]).toEqual({ ...draws[0], frameIndex: 3, deltaMs: 0 });
    renderer.frame(camera, 16);
    expect(runtime.frame).toHaveBeenCalledTimes(5);
    renderer.dispose();
  });

  it('only exposes hit data for the snapshot actually presented by a running context', () => {
    const host = document.createElement('div');
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host,
      width: 320,
      height: 200,
      createRuntime: () => runtime,
    });
    const villager: ProjectedEntityView = {
      ...terrain(),
      id: 7,
      kind: 'unit',
      layer: 'unit',
      entityType: 'villager',
      owner: 1,
      x: 2,
      y: 3,
      size: 0.7,
      currentHp: 40,
      maxHp: 40,
    };
    const point = worldToIso(villager.x + 0.5, villager.y + 0.5);

    renderer.present([villager], 0);
    renderer.frame({
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
      width: 320,
      height: 200,
      viewX: 0,
      viewY: 0,
      viewWidth: 320,
      viewHeight: 200,
      viewCorners: [],
    }, 0);
    expect(renderer.isInteractionReady()).toBe(true);
    expect(renderer.findPresentedEntitiesAtIsoPoint(point.x, point.y, 'selection')[0]?.id)
      .toBe(villager.id);
    // Sample just off the boot and one pixel above on the leather.
    // Commands stay exact and selection help stays one screen pixel.
    const edge = { x: point.x - 1, y: point.y };
    expect(renderer.findPresentedEntitiesAtIsoPoint(edge.x, edge.y, 'selection')[0]?.id).toBe(villager.id);
    expect(renderer.findPresentedEntitiesAtIsoPoint(edge.x, edge.y, 'command')).toEqual([]);
    expect(renderer.findPresentedEntitiesAtIsoPoint(edge.x, edge.y - 1, 'command')[0]?.id).toBe(villager.id);
    renderer.frame({
      scrollX: 0, scrollY: 0, zoom: 2.4, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    }, 0);
    expect(renderer.findPresentedEntitiesAtIsoPoint(edge.x, edge.y, 'selection')).toEqual([]);
    expect(renderer.findPresentedEntitiesAtIsoPoint(edge.x, edge.y - 1, 'selection')[0]?.id).toBe(villager.id);

    runtime.state = 'lost';
    renderer.present([{ ...villager, x: 4 }], 100);
    renderer.frame({
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
      width: 320,
      height: 200,
      viewX: 0,
      viewY: 0,
      viewWidth: 320,
      viewHeight: 200,
      viewCorners: [],
    }, 100);
    expect(renderer.isInteractionReady()).toBe(false);
    expect(renderer.findPresentedEntitiesAtIsoPoint(point.x, point.y, 'selection')).toEqual([]);

    runtime.state = 'running';
    renderer.frame({
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
      width: 320,
      height: 200,
      viewX: 0,
      viewY: 0,
      viewWidth: 320,
      viewHeight: 200,
      viewCorners: [],
    }, 16);
    expect(renderer.isInteractionReady()).toBe(true);
  });
  // Work 142, review round 2: a double-click looks for the bodies this hands
  // back, so it must hand back the body as presented, a walking villager's
  // gait and facing included, and not the recipe's still pose.
  it('hands back the presented polygons of a walking villager, which its still pose does not share', () => {
    const runtime = new FakeRuntime();
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'),
      width: 320,
      height: 200,
      createRuntime: () => runtime,
    });
    const camera = {
      scrollX: 0, scrollY: 0, zoom: 1, width: 320, height: 200,
      viewX: 0, viewY: 0, viewWidth: 320, viewHeight: 200, viewCorners: [],
    };
    const villager: ProjectedEntityView = {
      ...terrain(), id: 7, kind: 'unit', layer: 'unit', entityType: 'villager',
      owner: 1, x: 2, y: 3, size: 0.7, currentHp: 40, maxHp: 40,
    };
    expect(renderer.presentedHitPolygons(new Set([7])).size).toBe(0);
    renderer.present([villager], 0);
    renderer.frame(camera, 0);
    const walking = { ...villager, x: 3 };
    renderer.present([walking], 400);
    renderer.frame(camera, 400);

    const presented = renderer.presentedHitPolygons(new Set([7, 99]));
    expect([...presented.keys()]).toEqual([7]);
    const polygons = presented.get(7)!;
    expect(polygons.length).toBeGreaterThan(0);
    expect(polygons).not.toEqual(voxelEntityHitRegions(walking).map(({ polygon }) => polygon));
    // They are the body a click sees there.
    for (const polygon of polygons) {
      const middle = {
        x: polygon.reduce((sum, point) => sum + point.x, 0) / polygon.length,
        y: polygon.reduce((sum, point) => sum + point.y, 0) / polygon.length,
      };
      expect(renderer.findPresentedEntitiesAtIsoPoint(middle.x, middle.y, 'selection').map((entity) => entity.id)).toContain(7);
    }
  });
});
