// @vitest-environment jsdom
//
// The Natural ground's tier comes from the renderer the game's own WebGL context names (aoeDeGroundTier.ts): the
// world renderer asks the context the runtime's renderer factory built, asks again when a lost context comes back
// (it can come back as SwiftShader), and lets a stored override win over what it finds.
//
// Bound: fake contexts naming renderers. That a real SwiftShader page draws the single-sample tier is
// tests/browser/de-ground-frame-cost.spec.ts's, and that the forced blend draws there is de-ground-full-blend's.

import type { MeshLambertMaterial, ToneMapping } from 'three';
import { DirectionalLight, Mesh, WebGLRenderer } from 'three';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createAoeVoxelPresentationCoordinator } from '../../src/rendering/voxel/AoeVoxelPresentationCoordinator';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThreeRenderRuntimeOptions } from 'voxel/three';

import type { RendererNamingContext } from '../../src/rendering/voxel/aoeDeGroundTier';
import { AoeVoxelWorldRenderer, type ToneMappedRenderer } from '../../src/rendering/voxel/AoeVoxelWorldRenderer';
import { FakeRuntime } from './helpers/fakeVoxelRuntime';

const SWIFTSHADER = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)';
const RTX = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)';

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.body.replaceChildren();
});

function namingContext(named: { current: string | null }): RendererNamingContext {
  return {
    RENDERER: 0x1f01,
    getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 0x9246 }),
    getParameter: (parameter: number) => (parameter === 0x9246 ? named.current : null),
  };
}

function build(
  renderer: string | null,
  options: { getContext?: boolean; sunlight?: boolean; probeCpuRasteriser?: () => boolean } = {},
) {
  const runtime = new FakeRuntime();
  const named = { current: renderer };
  let seen: ThreeRenderRuntimeOptions | null = null;
  const world = new AoeVoxelWorldRenderer({
    host: document.createElement('div'),
    width: 320,
    height: 200,
    probeCpuRasteriser: options.probeCpuRasteriser,
    createRuntime: (runtimeOptions) => {
      seen = runtimeOptions;
      if (options.sunlight) {
        const sun = new DirectionalLight();
        sun.name = 'voxel-daylight-sun';
        runtimeOptions.scene!.add(sun);
        runtimeOptions.rendererFactory!({});
      }
      return runtime;
    },
    createWebGLRenderer: (): ToneMappedRenderer => Object.assign(
      options.sunlight ? Object.create(WebGLRenderer.prototype) : {},
      { shadowMap: {} },
      {
      domElement: { width: 320, height: 200 },
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      getSize: (target) => target,
      getPixelRatio: () => 1,
      dispose: vi.fn(),
      toneMapping: -1 as ToneMapping,
      toneMappingExposure: -1,
      ...(options.getContext === false ? {} : { getContext: () => namingContext(named) }),
    } satisfies ToneMappedRenderer),
  });
  // A real ThreeRenderRuntime calls the factory once, while it is being constructed.
  if (!options.sunlight) seen!.rendererFactory!({});
  const material = (): MeshLambertMaterial => {
    const mesh = seen!.scene?.getObjectByName('aoe2-de-ground');
    if (!(mesh instanceof Mesh)) throw new Error('The runtime was not lent a scene holding aoe2-de-ground.');
    return mesh.material as MeshLambertMaterial;
  };
  return { world, named, material, runtime, runtimeOptions: () => seen! };
}

describe('AoeVoxelWorldRenderer ground tier', () => {
  it('rebuilds a paused snapshot exactly once when restored sunlight switches paths', () => {
    const { world, named, runtime } = build(RTX, { sunlight: true });
    const frame = createSimulationBridge('aoe2-prototype').getRenderState();
    const coordinator = createAoeVoxelPresentationCoordinator({
      getBridge: () => ({ getRenderState: () => frame, getRenderInterpolationAlpha: () => 0 }),
      isActive: () => true,
      needsSnapshot: () => world.needsSnapshot,
      getPlacementPreviewState: () => null,
      getSelectionBoxState: () => null,
      centerCameraOnWorldPosition: () => undefined,
      present: (entities, time, overlay) => world.present(entities, time, overlay),
    });
    const patches = () => runtime.accepted.at(-1)!.batches.some(b => b.instanceKeys.some(k => k.includes('shadow')));
    coordinator.syncFromBridge(true);
    expect(world.state().sunShadows).toBe(true);
    expect(patches()).toBe(false);
    for (const renderer of [SWIFTSHADER, RTX]) {
      const before = runtime.accepted.length;
      named.current = renderer;
      world.canvas.dispatchEvent(new Event('webglcontextrestored'));
      coordinator.syncFromBridge();
      expect(patches()).toBe(renderer === SWIFTSHADER);
      coordinator.syncFromBridge();
      expect(runtime.accepted).toHaveLength(before + 1);
    }
    world.dispose();
  });

  it('draws one sample per pixel when the context names SwiftShader', () => {
    const { world, material } = build(SWIFTSHADER);
    expect(world.state().rasteriser).toBe(SWIFTSHADER);
    expect(world.state().groundTier).toBe('single-sample');
    expect(material().defines).toHaveProperty('DE_GROUND_SINGLE_SAMPLE');
    world.dispose();
  });

  it('keeps the blend on a graphics card, and on a renderer that names nothing', () => {
    const gpu = build(RTX);
    expect(gpu.world.state().groundTier).toBe('blend');
    expect(gpu.material().defines?.DE_GROUND_SINGLE_SAMPLE).toBeUndefined();
    gpu.world.dispose();
    const unnamed = build(null);
    expect(unnamed.world.state()).toMatchObject({ groundTier: 'blend', rasteriser: null });
    unnamed.world.dispose();
    const noContext = build(SWIFTSHADER, { getContext: false });
    expect(noContext.world.state()).toMatchObject({ groundTier: 'blend', rasteriser: null });
    noContext.world.dispose();
  });

  it('lets a stored tier win over the renderer, both ways', () => {
    window.localStorage.setItem('aoe2:de-ground-tier', 'blend');
    const forcedBlend = build(SWIFTSHADER);
    expect(forcedBlend.world.state()).toMatchObject({ groundTier: 'blend', rasteriser: SWIFTSHADER });
    forcedBlend.world.dispose();
    window.localStorage.setItem('aoe2:de-ground-tier', 'single-sample');
    const forcedSingle = build(RTX);
    expect(forcedSingle.world.state().groundTier).toBe('single-sample');
    forcedSingle.world.dispose();
  });

  it('asks again when a lost context is restored, which can come back as SwiftShader', () => {
    const { world, named } = build(RTX);
    expect(world.state().groundTier).toBe('blend');
    named.current = SWIFTSHADER;
    world.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(world.state()).toMatchObject({ groundTier: 'single-sample', rasteriser: SWIFTSHADER });
    world.dispose();
    // Disposed, it stops listening.
    named.current = RTX;
    world.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(world.state()).toMatchObject({ groundTier: 'single-sample', rasteriser: SWIFTSHADER });
  });

  it('disables WebGL MSAA when probing detects a CPU rasteriser and keeps it on hardware', () => {
    const sw = build(SWIFTSHADER, { probeCpuRasteriser: () => true });
    expect(sw.runtimeOptions().rendererParameters?.antialias).toBe(false);
    sw.world.dispose();
    const gpu = build(RTX, { probeCpuRasteriser: () => false });
    expect(gpu.runtimeOptions().rendererParameters?.antialias).toBe(true);
    gpu.world.dispose();
  });

  it('marks the document root on a CPU rasteriser, updates on context restore, and clears on dispose', () => {
    const { world, named } = build(RTX);
    expect(document.documentElement.dataset.cpuRasteriser).toBeUndefined();
    named.current = SWIFTSHADER;
    world.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(document.documentElement.dataset.cpuRasteriser).toBe('true');
    named.current = RTX;
    world.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(document.documentElement.dataset.cpuRasteriser).toBeUndefined();
    named.current = SWIFTSHADER;
    world.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(document.documentElement.dataset.cpuRasteriser).toBe('true');
    world.dispose();
    expect(document.documentElement.dataset.cpuRasteriser).toBeUndefined();
  });

  it('keeps field and base model meshes at close zoom on a CPU rasteriser while keeping full detail on hardware', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const renderState = bridge.getRenderState();
    const overlay = { frame: renderState.frame, placementPreview: null, selectionPreviewEntityIds: [] };
    const camera = {
      scrollX: 0, scrollY: 320, zoom: 2.4, width: 1280, height: 720,
      viewX: 0, viewY: 320, viewWidth: 1280 / 2.4, viewHeight: 720 / 2.4, viewCorners: [],
    };
    const gpu = build(RTX);
    gpu.world.present(renderState.entities, 0, overlay);
    gpu.world.frame(camera, 16);
    const gpuTriangles = gpu.world.state().models.triangles;
    gpu.world.dispose();

    const sw = build(SWIFTSHADER);
    sw.world.present(renderState.entities, 0, overlay);
    sw.world.frame(camera, 16);
    const swTriangles = sw.world.state().models.triangles;
    sw.world.dispose();

    expect(swTriangles).toBeGreaterThan(0);
    expect(swTriangles).toBeLessThan(gpuTriangles);
  });
});
