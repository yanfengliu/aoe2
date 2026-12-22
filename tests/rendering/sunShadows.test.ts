import { DirectionalLight, FrontSide, type InstancedMesh, type Material, Matrix4, Mesh, Scene, WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { SunShadows } from '../../src/rendering/foundry/SunShadows';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

it('selects one path, refits the map on a pan and skips an unchanged paused frame', () => {
  const scene = new Scene();
  const sun = new DirectionalLight();
  sun.name = 'voxel-daylight-sun';
  scene.add(sun);
  const ground = new Mesh();
  const renderer = Object.assign(Object.create(WebGLRenderer.prototype), { shadowMap: {} });
  const map = new SunShadows();
  for (const name of [null, 'SwiftShader', 'llvmpipe']) {
    expect(map.select(scene, renderer, ground, name, true)).toBe(false);
    expect(ground.receiveShadow || sun.castShadow || renderer.shadowMap.enabled).toBe(false);
  }
  expect(map.select(scene, renderer, ground, 'Apple M5', true)).toBe(true);
  const view = { center: { x: 15, y: 0, z: 15 }, width: 1440, height: 900, zoom: 1.5 };
  const world = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.createSnapshot(createSimulationBridge('aoe2-prototype').getRenderState().entities.filter(e => e.kind !== 'tile'));
  const frame = adapter.modelFrame()!;
  const draw = (f = frame) => map.update(view, world.update(f, true, view));
  draw();
  expect(sun.castShadow && ground.receiveShadow && sun.shadow.needsUpdate).toBe(true);
  expect(sun.shadow.camera.right).toBeGreaterThan(16);
  sun.shadow.needsUpdate = false;
  draw();
  expect(sun.shadow.needsUpdate).toBe(false);
  // At a canopy threshold even a stationary frame can change shadow
  // casters with no change to the rounded projection dimensions.
  view.zoom = 1.461;
  draw();
  const span = sun.shadow.camera.right;
  sun.shadow.needsUpdate = false;
  view.zoom = 1.459;
  draw();
  expect(sun.shadow.camera.right).toBe(span);
  expect(sun.shadow.needsUpdate).toBe(true);
  sun.shadow.needsUpdate = false;
  view.zoom = 1.859;
  draw();
  const distant = world.stats().triangles;
  sun.shadow.needsUpdate = false;
  view.zoom = 1.861;
  draw();
  expect(world.stats().triangles).toBeGreaterThan(distant);
  expect(sun.shadow.needsUpdate).toBe(true);
  sun.shadow.needsUpdate = false;
  draw();
  expect(sun.shadow.needsUpdate).toBe(false);
  view.center.x++;
  draw();
  expect(sun.shadow.needsUpdate).toBe(true);
  sun.shadow.needsUpdate = false;
  draw({ ...frame });
  expect(sun.shadow.needsUpdate).toBe(true);
  expect(map.select(scene, renderer, ground, 'Apple M5', false)).toBe(false);
  expect(sun.castShadow || ground.receiveShadow).toBe(false);
  world.dispose();
  map.dispose();
});

it('removes duplicate ground patches, restores the fallback and never casts from memory or previews', () => {
  const visible = createSimulationBridge('aoe2-prototype').getRenderState().entities.filter(e => e.kind !== 'tile');
  const adapter = new AoeVoxelAdapter({ models: true });
  const shadows = () => adapter.createSnapshot(visible).batches.flatMap(b => b.instanceKeys.filter(k => k.includes('shadow')));
  const before = shadows();
  expect(before.length).toBeGreaterThan(10);
  adapter.useSunMap(true);
  expect(shadows()).toHaveLength(0);
  const scene = new Scene();
  const models = new WorldModels(scene);
  models.update(adapter.modelFrame());
  const casters = scene.children.filter(child => child.castShadow);
  expect(casters.map(m => m.name).sort()).toEqual(['Foundry actors', 'Foundry rigid units', 'Foundry scenery']);
  const actors = scene.getObjectByName('Foundry actors')!;
  expect(actors.customDepthMaterial).toBeDefined();
  // Ground-only shadows can use the lit face, even on single-sided cloth.
  const { material } = actors as Mesh;
  expect((material as Material).shadowSide).toBe(FrontSide);
  adapter.useSunMap(false);
  expect(shadows()).toEqual(before);
  models.dispose();
});

it('grounds a near tree in the existing contact batch only while it is visible and lit', () => {
  const tree = createSimulationBridge('aoe2-prototype')
    .getRenderState()
    .entities.find((e) => e.entityType === 'tree')!;
  expect(tree).toBeDefined();
  const scene = new Scene();
  const models = new WorldModels(scene);
  try {
    const adapter = new AoeVoxelAdapter({ models: true });
    adapter.useSunMap(true);
    adapter.createSnapshot([tree]);
    const frame = adapter.modelFrame();
    models.update(frame, true, 2.4);
    const patch = scene.getObjectByName('Foundry contacts') as InstancedMesh;
    expect(patch.count).toBe(1);
    const m = new Matrix4();
    patch.getMatrixAt(0, m);
    expect(m.elements[12]).toBeCloseTo(tree.x + 0.5);
    expect(m.elements[14]).toBeCloseTo(tree.y + 0.5);
    // Keep every corner inside the cell, even next to unexplored terrain.
    expect(Math.abs(m.elements[0]) + Math.abs(m.elements[8])).toBeLessThan(1);
    expect(Math.abs(m.elements[2]) + Math.abs(m.elements[10])).toBeLessThan(1);
    models.update(frame, true, 0.68);
    expect(patch.visible).toBe(false);
    models.update(frame, true, 2.4);
    expect(patch.visible).toBe(true);
    models.update(frame, false, 2.4);
    expect(patch.visible).toBe(false);
    adapter.createSnapshot([{ ...tree, isMemory: true }]);
    models.update(adapter.modelFrame(), true, 2.4);
    expect(patch.visible).toBe(false);
  } finally {
    models.dispose();
  }
});

it('anchors a broad contact per visible unit and one under each scout hoof in direct sun', () => {
  const units = createSimulationBridge('aoe2-prototype').getRenderState().entities.filter(e => e.layer === 'unit');
  expect(units.length).toBeGreaterThan(1);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.useSunMap(true);
  adapter.createSnapshot(units);
  const frame = adapter.modelFrame();
  models.update(frame, true);
  const patches = scene.getObjectByName('Foundry contacts') as InstancedMesh;
  const riders = units.filter(unit => unit.entityType === 'scout');
  expect(riders).toHaveLength(1);
  expect(patches.count).toBe(units.length + riders.length * 4);
  expect(patches.castShadow).toBe(false);
  const m = new Matrix4();
  patches.getMatrixAt(0, m);
  const entity = frame!.entities[0]!.entity;
  expect(m.elements[12]).toBeCloseTo(entity.x + .5);
  expect(m.elements[14]).toBeCloseTo(entity.y + .5);
  const version = patches.instanceMatrix.version;
  models.update(frame, true);
  expect(patches.instanceMatrix.version).toBe(version);
  models.update(frame, false);
  expect(patches.visible).toBe(false);
  models.update(frame, true);
  expect(patches.visible).toBe(true);
  models.update(null);
  expect(patches.visible).toBe(false);
  expect(models.stats().matrixWrites).toBe(0);
  expect(models.stats().triangles).toBe(0);
  models.dispose();
  expect(scene.getObjectByName('Foundry contacts')).toBeUndefined();
});
