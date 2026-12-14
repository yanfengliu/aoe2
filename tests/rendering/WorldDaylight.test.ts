// @vitest-environment jsdom
import {
  ACESFilmicToneMapping,
  Mesh,
  type BufferGeometry,
  type DataTexture,
  type MeshLambertMaterial,
  type ToneMapping,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThreeRenderRuntimeOptions } from 'voxel/three';

import type { DeGroundUniforms } from '../../src/rendering/voxel/aoeDeGroundShader';
import type { AoeVoxelOverlayInput } from '../../src/rendering/voxel/aoeVoxelOverlayParts';
import {
  AoeVoxelWorldRenderer,
  type ToneMappedRenderer,
} from '../../src/rendering/voxel/AoeVoxelWorldRenderer';
import { FakeRuntime, terrain } from './helpers/fakeVoxelRuntime';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('world daylight and textured ground', () => {
  function fakeWebGLRenderer(): ToneMappedRenderer {
    return {
      domElement: { width: 320, height: 200 },
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      getSize: (target) => target,
      getPixelRatio: () => 1,
      dispose: vi.fn(),
      toneMapping: -1 as ToneMapping,
      toneMappingExposure: -1,
    };
  }

  // Builds a renderer and plays the runtime's part: a real ThreeRenderRuntime
  // calls `rendererFactory` once, while it is being constructed.
  function build() {
    const runtime = new FakeRuntime();
    let seen: ThreeRenderRuntimeOptions | null = null;
    const renderer = new AoeVoxelWorldRenderer({
      host: document.createElement('div'),
      width: 320,
      height: 200,
      createRuntime: (options) => { seen = options; return runtime; },
      createWebGLRenderer: fakeWebGLRenderer,
    });
    const webgl = seen!.rendererFactory!({}) as ToneMappedRenderer;
    return { runtime, renderer, options: seen!, webgl };
  }

  // The textured ground in the scene the runtime was lent, and the data it was last given.
  function groundMesh(options: ThreeRenderRuntimeOptions): Mesh<BufferGeometry, MeshLambertMaterial> {
    const mesh = options.scene?.getObjectByName('aoe2-de-ground');
    if (!(mesh instanceof Mesh)) throw new Error('The runtime was not lent a scene holding aoe2-de-ground.');
    return mesh as Mesh<BufferGeometry, MeshLambertMaterial>;
  }
  // fog: each cell's fog level, the R channel of the fields texture.
  function groundData(options: ThreeRenderRuntimeOptions): { cells: Uint8Array; fog: Uint8Array } {
    const uniforms = groundMesh(options).material.userData.deGroundUniforms as DeGroundUniforms;
    return {
      cells: (uniforms.deCells.value as DataTexture).image.data as Uint8Array,
      fog: ((uniforms.deFields.value as DataTexture).image.data as Uint8Array).filter((_, index) => index % 4 === 0),
    };
  }

  // Cell 0 is explored and not visible; cell 1 is visible.
  const fogOverlays: AoeVoxelOverlayInput = {
    frame: {
      tick: 1,
      playerId: 1,
      seed: 'daylight',
      mapWidth: 2,
      mapHeight: 1,
      visibleCells: [1],
      exploredCells: [0, 1],
      recentUnitDeaths: [],
      projectiles: [],
    },
    placementPreview: null,
    selectionPreviewEntityIds: [],
  };

  it('draws directly with ACES and no screen pass', () => {
    const { renderer, options, webgl } = build();
    expect(options.stylizedResolve).toBeUndefined();
    expect(webgl.toneMapping).toBe(ACESFilmicToneMapping);
    expect(webgl.toneMappingExposure).toBeCloseTo(1.5, 10);
    expect(renderer.state().ground).toBe('textured');
    renderer.dispose();
  });

  it('keeps ground and fog in sync when the bridge is replaced at the same tick', () => {
    const { runtime, renderer, options } = build();
    const ground = [terrain(), { ...terrain(), id: 2, x: 1 }];
    const allVisible = { ...fogOverlays, frame: { ...fogOverlays.frame!, visibleCells: [0, 1] } };

    renderer.present(ground, 100, allVisible);
    expect(groundData(options).fog[0]).toBe(255);
    renderer.resetForBridgeSwap();
    renderer.present(ground, 100, fogOverlays);
    expect(runtime.accepted.at(-1)!.chunks).toEqual([]);
    const fog = groundData(options).fog;
    expect(fog[0]).toBe(Math.round(0.6 * 255));
    expect(fog[1]).toBe(255);
    renderer.dispose();
  });
});
