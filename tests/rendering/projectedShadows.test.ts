// @vitest-environment jsdom
// Compare both actual Three presenters at the draw boundary. Only WebGL is stubbed.
import { InstancedMesh, Mesh, NoToneMapping, type Scene, type MeshBasicMaterial, type BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ThreeRenderRuntime } from 'voxel/three';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelWorldRenderer } from '../../src/rendering/voxel/AoeVoxelWorldRenderer';
import { terrain } from './helpers/fakeVoxelRuntime';

const camera = {
  scrollX: -400, scrollY: -300, zoom: 1, width: 800, height: 600,
  viewX: -400, viewY: -300, viewWidth: 800, viewHeight: 600, viewCorners: [],
};

function createWorld(external = false) {
  let scene: Scene;
  const world = new AoeVoxelWorldRenderer({
    host: document.createElement('div'), width: 800, height: 600,
    createRuntime: external ? options => new ThreeRenderRuntime(options) : undefined,
    createWebGLRenderer: ({ canvas }) => ({
      domElement: canvas as HTMLCanvasElement,
      toneMapping: NoToneMapping, toneMappingExposure: 1,
      setSize() {}, setPixelRatio() {}, getSize: target => target.set(800, 600), getPixelRatio: () => 1,
      render: (s) => { scene = s; }, dispose() {},
    }),
  });
  return {
    world,
    draw() {
      world.frame(camera, 16);
      return scene;
    },
  };
}

function trees(n: number, shift = 0): ProjectedEntityView[] {
  return Array.from({ length: n }, (_, i) => ({
    ...terrain(), id: i + 2, layer: 'resource', kind: 'resource', entityType: 'tree',
    x: 2 + i % 8 + shift, y: 4 + Math.floor(i / 8),
  }));
}

const lane = 'aoe2:batch:shadow-parts';
function packed(scene: Scene) {
  expect(scene.getObjectByName(lane)).toBeUndefined();
  const mesh = scene.getObjectByName('Projected shadows');
  expect(mesh).toBeInstanceOf(Mesh);
  expect(mesh).not.toBeInstanceOf(InstancedMesh);
  return mesh as Mesh<BufferGeometry, MeshBasicMaterial>;
}

describe('projected shadows in the game renderer', () => {
  it('draws the same ordered triangles, linear colours, layer state and sort sphere as the external runtime', () => {
    const game = createWorld();
    const reference = createWorld(true);
    try {
      const actors: ProjectedEntityView[] = [
        { ...terrain(), id: 100, x: 5.125, y: 5.5, kind: 'unit', layer: 'unit', owner: 2, entityType: 'villager' },
        { ...terrain(), id: 101, x: 7, y: 6, kind: 'building', layer: 'building', owner: 1,
          entityType: 'town-center', footprintWidth: 4, footprintHeight: 4 },
      ];
      for (const [frame, entities] of [[...trees(16), ...actors], trees(3, 0.25), actors].entries()) {
        game.world.present(entities, frame * 100);
        reference.world.present(entities, frame * 100);
        const actual = packed(game.draw());
        const original = reference.draw().getObjectByName(lane) as InstancedMesh<BufferGeometry, MeshBasicMaterial>;
        expect(original).toBeInstanceOf(InstancedMesh);
        expect(original.count).toBeGreaterThan(1);
        expect(actual.visible).toBe(true);
        expect(game.world.state().projectedShadowTriangles).toBe(original.count);
        expect(reference.world.state().projectedShadowTriangles).toBe(0);
        expect(actual.renderOrder).toBe(original.renderOrder);
        for (const field of ['opacity', 'depthWrite', 'depthTest', 'transparent', 'side', 'forceSinglePass',
          'toneMapped', 'blending'] as const) expect(actual.material[field], field).toBe(original.material[field]);
        expect(actual.material.vertexColors).toBe(true);
        expect(actual.material.color).toEqual(original.material.color);
        const g = actual.geometry;
        expect(g.index).toBeNull();
        expect(g.drawRange).toEqual({ start: 0, count: 3 * original.count });
        expect(g.boundingSphere).toEqual(original.boundingSphere);
        const expected = new Float32Array(9 * original.count);
        const colors = new Float32Array(expected.length);
        const corners = original.geometry.getAttribute('position');
        const m = original.instanceMatrix.array;
        for (let i = 0; i < original.count; i++) {
          for (let j = 0; j < 3; j++) {
            const v = original.geometry.index!.getX(j);
            for (let row = 0; row < 3; row++) {
              const offset = i * 16 + row;
              const index = 9 * i + j * 3 + row;
              expected[index] = Math.fround(corners.getX(v) * m[offset]! + corners.getY(v) * m[offset + 4]!
                + corners.getZ(v) * m[offset + 8]!) + m[offset + 12]!;
              colors[index] = original.instanceColor!.array[i * 3 + row]!;
            }
          }
        }
        expect(g.getAttribute('position').array.slice(0, expected.length)).toEqual(expected);
        expect(g.getAttribute('color').array.slice(0, colors.length)).toEqual(colors);
        // A shadow can cross the shroud. Blending it onto pure black
        // must never add a channel, even on the unlit fallback renderer.
        expect(colors.every(value => value === 0)).toBe(true);
      }
    } finally { game.world.dispose(); reference.world.dispose(); }
  });

  it('lets daylight through the tree crown and keeps the plain shadow opaque underneath a worker', () => {
    const { world, draw } = createWorld();
    const release = vi.fn();
    try {
      world.present(trees(12), 0);
      const mesh = packed(draw());
      const map = mesh.material.alphaMap;
      expect(map).toBeTruthy();
      map!.addEventListener('dispose', release);
      expect(mesh.material.alphaTest).toBeGreaterThan(0);
      // Sample interior fragments of the submitted triangles at several
      // depths. A cropped atlas, a constant UV or a missing chart fails.
      const {data, width, height} = map!.image as {data: Uint8Array; width: number; height: number};
      function samples() {
        const uv = mesh.geometry.getAttribute('uv');
        const values: number[] = [];
        for (let i = 0; i < mesh.geometry.drawRange.count; i += 3) {
          for (let j = 1; j < 6; ++j) for (let k = 1; k < 7 - j; ++k) {
            const a = j / 7, b = k / 7, c = 1 - a - b;
            const u = a * uv.getX(i) + b * uv.getX(i + 1) + c * uv.getX(i + 2);
            const v = a * uv.getY(i) + b * uv.getY(i + 1) + c * uv.getY(i + 2);
            values.push(data[2 * (Math.floor(v * height) * width + Math.floor(u * width)) + 1]);
          }
        }
        return values;
      }
      const forest = samples();
      expect(forest.filter(a => a === 0).length).toBeGreaterThan(forest.length * .04);
      expect(forest.filter(a => a >= 170).length).toBeGreaterThan(forest.length * .15);
      expect(forest.filter(a => a > 0 && a < 255).length).toBeGreaterThan(0);
      world.present([{...terrain(), id: 2, layer:'unit', kind:'unit', entityType:'villager', owner:1}], 100);
      draw();
      const figure = samples();
      expect(figure.length).toBeGreaterThan(0);
      expect(figure.every(a => a === 255)).toBe(true);
    } finally {
      world.dispose();
    }
    expect(release).toHaveBeenCalledOnce();
  });

  it('keeps uploads stable for unchanged trees, frees grown buffers, hides empty frames and restores a replaced world', () => {
    const { world, draw } = createWorld();
    let release;
    try {
      const grove = trees(2);
      world.present(grove, 0);
      const mesh = packed(draw());
      const first = mesh.geometry;
      const disposal = vi.fn();
      first.addEventListener('dispose', disposal);
      const attr = first.attributes.position!;
      const version = 'version' in attr ? attr.version : -1;
      expect(version).toBeGreaterThan(0);
      world.present(grove, 100);
      draw();
      expect(mesh.geometry).toBe(first);
      expect(mesh.geometry.attributes.position).toMatchObject({ version });
      world.present(trees(64), 200);
      draw();
      expect(disposal).toHaveBeenCalledOnce();
      expect(mesh.geometry).not.toBe(first);
      const grown = mesh.geometry;
      world.present(grove, 300);
      draw();
      expect(mesh.geometry).toBe(grown);
      const range = { ...grown.drawRange };
      const old = grown.attributes.position!.array.slice(0, range.count * 3);
      const oldUv = grown.attributes.uv!.array.slice(0, range.count * 2);
      const swap = world.beginBridgeSwap();
      world.present(trees(4, 20), 0);
      draw();
      expect(grown.attributes.position!.array.slice(0, old.length)).not.toEqual(old);
      expect(grown.attributes.uv!.array.slice(0, oldUv.length)).not.toEqual(oldUv);
      swap.rollback();
      draw();
      expect(grown.drawRange).toEqual(range);
      expect(grown.attributes.position!.array.slice(0, old.length)).toEqual(old);
      expect(grown.attributes.uv!.array.slice(0, oldUv.length)).toEqual(oldUv);
      world.present([], 400);
      draw();
      expect(mesh.visible).toBe(false);
      expect(world.state().projectedShadowTriangles).toBe(0);
      expect(grown.drawRange.count).toBe(0);
      release = vi.fn();
      mesh.geometry.addEventListener('dispose', release);
      mesh.material.addEventListener('dispose', release);
    } finally { world.dispose(); }
    expect(release).toHaveBeenCalledTimes(2);
  });
});
