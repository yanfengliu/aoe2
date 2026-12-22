import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RenderWorld, type RenderSnapshotV1 } from 'voxel/core';
import { ThreeRenderRuntime, type RendererLike } from 'voxel/three';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { ProjectedFrameView, ProjectedProjectileView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { EMPTY_VOXEL_OVERLAYS } from '../../src/rendering/voxel/aoeVoxelOverlayParts';
import { aoeVoxelSnapshotDelta } from '../../src/rendering/voxel/aoeVoxelSnapshotDelta';

const sights = Array.from({ length: 256 }, (_, i) => i);
const classes = ['arrow', 'bolt', 'stone', 'boulder', 'cannonball'] as const;
const salvo = classes.map((visual, id) => ({
  id, visual, originX: 4, originY: 4 + id, aimX: 12, aimY: 4 + id, launchTick: 0, impactTick: 10,
}));

function snapshot(
  adapter: AoeVoxelAdapter, projectiles: ProjectedProjectileView[], time = 5, visibleCells = sights,
) {
  const tick = Math.floor(time);
  const frame: ProjectedFrameView = {
    seed: 'siege', playerId: 1, mapWidth: 16, mapHeight: 16, tick, visibleCells, exploredCells: [],
    recentUnitDeaths: [], projectiles,
  };
  return adapter.createSnapshot([], time * 100, { ...EMPTY_VOXEL_OVERLAYS, frame, projectileAlpha: time - tick });
}

function inspect(next: RenderSnapshotV1, id: number) {
  const key = 'ui:projectile:' + id;
  const batch = next.batches.find(b => b.instanceKeys.includes(key))!;
  const slot = batch.instanceKeys.indexOf(key);
  const geometry = next.resources.find(r => r.key === batch.geometryKey);
  const material = next.resources.find(r => r.key === batch.materialKey);
  if (geometry?.kind !== 'geometry' || material?.kind !== 'material') throw Error('Missing projectile resources');
  const pivot = new Vector3().copy(geometry.pivot);
  const matrix = new Matrix4().fromArray(batch.matrices, 16 * slot);
  const points = Array.from(geometry.indices, i => new Vector3().fromArray(geometry.positions, 3 * i).sub(pivot));
  const normals = Array.from(geometry.indices, i => new Vector3().fromArray(geometry.normals, 3 * i));
  const colors = Array.from(geometry.indices, i => geometry.colors?.slice(3 * i, 3 * i + 3).join(','));
  const scale = new Vector3().setFromMatrixScale(matrix);
  return { batch, slot, geometry, material, matrix, points, normals, colors, scale };
}

describe('siege projectiles in the production renderer', () => {
  it.each([
    ['scorpion-ranged-fixture', 'scorpion', 'bolt', 19],
    ['trebuchet-vs-building-fixture', 'trebuchet', 'boulder', 20],
  ] as const)('shows a single shaped projectile during the first flight in %s', (seed, unit, visual, target) => {
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const shooter = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === unit)!;
    expect(game.selectUnitsByIds([shooter.id])).toBe(true);
    expect(game.issueContextCommand(target, 8)).toBe(true);
    for (let i = 0; i < 150; i++) {
      game.step(100);
      if (game.getRenderState().frame?.projectiles.some(p => p.visual === visual)) break;
    }
    const { frame } = game.getRenderState();
    const shot = frame!.projectiles.find(p => p.visual === visual);
    expect(shot).toBeDefined();
    const adapter = new AoeVoxelAdapter({ models: true });
    const snapshot = adapter.createSnapshot([], frame!.tick * 100, { ...EMPTY_VOXEL_OVERLAYS, frame });
    const batches = snapshot.batches.filter(b => b.instanceKeys.includes('ui:projectile:' + shot!.id));
    expect(batches).toHaveLength(1);
    const geometry = snapshot.resources.find(r => r.key === batches[0].geometryKey);
    expect(geometry?.kind === 'geometry' && geometry.indices.length).toBeGreaterThan(36);
  });

  it('uses five different meshes, with no degenerate packed triangles or extra targets', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const next = snapshot(adapter, salvo);
    const shots = salvo.map(({ id }) => inspect(next, id));
    expect(new Set(shots.map(s => s.geometry.key)).size).toBe(5);
    expect(adapter.latestHitState()?.entities).toEqual([]);
    for (const { points, normals, matrix, batch } of shots) {
      expect(batch.animation).toBeUndefined();
      const world = points.map(p => p.applyMatrix4(matrix));
      let least = Infinity;
      for (let i = 0; i < points.length; i += 3) {
        const [a, b, c] = world.slice(i, i + 3);
        least = Math.min(least, b.clone().sub(a).cross(c.clone().sub(a)).length());
      }
      expect(least).toBeGreaterThan(1e-8);
      expect(normals.every(n => Math.abs(n.length() - 1) < 1e-5)).toBe(true);
    }
  });

  it('gives the Scorpion a tapered oak shaft, bindings, swept vanes and one pointed iron head on its tangent', () => {
    const next = snapshot(new AoeVoxelAdapter({ models: true }), salvo, 7);
    const { points, matrix, scale, colors, material } = inspect(next, 1);
    const arrow = inspect(next, 0);
    expect(scale.z).toBeGreaterThan(arrow.scale.z);
    expect(scale.z).toBeLessThan(.85);
    expect(scale.x).toBeLessThan(.15);
    expect(material.vertexColors).toBe(true);
    const radius = (p: Vector3) => Math.hypot(p.x, p.y);
    const shaft = points.filter(p => Math.abs(p.z) < .22);
    const widest = Math.max(...shaft.map(radius));
    expect(widest * 2 * scale.x).toBeLessThan(.065);
    expect(new Set(shaft.map(p => radius(p).toFixed(3))).size).toBeGreaterThan(2);
    expect(new Set(colors.filter((_, i) => Math.abs(points[i].z) < .22)).size).toBeGreaterThan(8);
    const fletching = points.filter(p => p.z < -.27 && radius(p) > .3);
    expect(new Set(fletching.map(p => Math.atan2(p.y, p.x).toFixed(2))).size).toBeGreaterThanOrEqual(3);
    expect(points.some(p => p.z > .26 && radius(p) > .29)).toBe(true);
    const tip = points.filter(p => p.z > .49);
    expect(tip.length).toBeGreaterThanOrEqual(4);
    expect(tip.every(p => radius(p) < .001)).toBe(true);
    const tangent = new Vector3(8, 4 * .55 * .45 * (1 - 2 * .7), 0).normalize();
    expect(tip[0].transformDirection(matrix).dot(tangent)).toBeCloseTo(1, 6);
  });

  it('lights irregular, grained granite and a smooth dark iron ball at the scale of the launcher', () => {
    const next = snapshot(new AoeVoxelAdapter({ models: true }), salvo);
    const stone = inspect(next, 2), boulder = inspect(next, 3), iron = inspect(next, 4);
    expect(stone.scale.x).toBeGreaterThan(iron.scale.x);
    expect(boulder.scale.x).toBeGreaterThan(stone.scale.x);
    expect(stone.scale.x).toBeLessThan(.27);
    expect(boulder.scale.x).toBeLessThan(.36);
    expect(iron.scale.x).toBeLessThan(.18);
    expect(stone.geometry.positions).not.toEqual(boulder.geometry.positions);
    for (const { points, normals, material, colors } of [stone, boulder]) {
      expect(material).toMatchObject({ vertexColors: true, shading: 'lambert' });
      expect(new Set(colors).size).toBeGreaterThan(14);
      const radii = points.map(p => p.length());
      expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(.09);
      expect(normals.every((n, i) => n.dot(points[i]) > 0)).toBe(true);
    }
    expect(iron.material.shading).toBe('standard');
    expect(iron.material.metalness).toBeGreaterThanOrEqual(.4);
    // The renderer adds screen-space roughness to small curved surfaces.
    // Keep the polished shot separate from the world's duller metal.
    expect(iron.material.roughness).toBeLessThan(.3);
    expect(iron.material.key).not.toBe(next.batches.find(b => b.key === 'aoe2:batch:moving-metal-parts')!.materialKey);
    expect(Math.max(...iron.batch.colors!.slice(0, 3))).toBeLessThan(100);
    expect(iron.points.every((p, i) => Math.abs(p.length() - .5) < .001
      && p.dot(iron.normals[i]) > .499)).toBe(true);
  });

  it('tumbles stone and boulder on the fractional simulation clock without drifting when paused or replayed', () => {
    const adapter = new AoeVoxelAdapter({ models: true, snapshotMode: 'borrowed' });
    const first = snapshot(adapter, salvo);
    const fractional = snapshot(adapter, salvo, 5.5);
    const paused = snapshot(adapter, salvo, 5.5);
    adapter.resetForBridgeSwap();
    const replayed = snapshot(adapter, salvo, 5.5);
    for (const id of [2, 3]) {
      const left = (s: RenderSnapshotV1) => new Vector3().setFromMatrixColumn(inspect(s, id).matrix, 0).normalize();
      expect(left(first).angleTo(left(fractional))).toBeGreaterThan(.04);
      expect(inspect(fractional, id).matrix).toEqual(inspect(paused, id).matrix);
      expect(inspect(fractional, id).matrix).toEqual(inspect(replayed, id).matrix);
    }
  });

  it('rebuilds the last visible meshes after context loss and keeps admitting shots across a seek', () => {
    const canvas = Object.assign(new EventTarget(), { width: 320, height: 200 });
    const renderer: RendererLike = {
      domElement: canvas, render() {}, setSize() {}, setPixelRatio() {}, dispose() {},
      getSize: target => target.set(320, 200), getPixelRatio: () => 1,
    };
    const scene = new Scene();
    const runtime = new ThreeRenderRuntime({ renderer, scene, width: 320, height: 200 });
    const adapter = new AoeVoxelAdapter({ models: true, snapshotMode: 'borrowed' });
    let frame = 0;
    let previous: RenderSnapshotV1 | null = null;
    const draw = () => runtime.frame({ nowMs: 16 * frame, deltaMs: 16, frameIndex: frame++ });
    function present(shots: ProjectedProjectileView[], time: number) {
      const next = snapshot(adapter, shots, time);
      const delta = previous && aoeVoxelSnapshotDelta(previous, next);
      const result = delta ? runtime.acceptDelta(delta) : runtime.acceptSnapshot(next);
      expect(result.status).toBe('accepted');
      previous = next;
      draw();
      return next;
    }
    function check(next: RenderSnapshotV1) {
      expect(runtime.metrics().presentedRevision).toBe(next.revision);
      for (const { id } of salvo) {
        const { batch, geometry, matrix } = inspect(next, id);
        const mesh = scene.getObjectByName(batch.key) as InstancedMesh;
        expect(mesh).toBeInstanceOf(InstancedMesh);
        expect(mesh.count).toBe(1);
        expect(mesh.geometry.index!.count).toBe(geometry.indices.length);
        const pose = new Matrix4();
        mesh.getMatrixAt(0, pose);
        expect(pose).toEqual(matrix);
      }
    }
    try {
      present([], 2);
      const first = present(salvo, 6.5);
      check(first);
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
      expect(runtime.metrics().state).toBe('lost');
      canvas.dispatchEvent(new Event('webglcontextrestored'));
      draw();
      draw();
      check(first);
      present([], 1);
      expect(runtime.metrics().instances).toBe(0);
      check(present(salvo, 4.75));
      adapter.resetForBridgeSwap();
      present([], 1);
      expect(runtime.metrics().geometryResources).toBe(5);
      check(present(salvo, 5));
    } finally { runtime.dispose(); }
  });

  it.each(['borrowed', 'detached'] as const)('admits recurring volleys, fog and replay seeks via delta and full snapshots in %s mode', snapshotMode => {
    const adapter = new AoeVoxelAdapter({ models: true, snapshotMode });
    const incremental = new RenderWorld(), complete = new RenderWorld();
    let previous: RenderSnapshotV1 | null = null;
    function check(shotList: ProjectedProjectileView[], time = 5, visible = sights) {
      const next = snapshot(adapter, shotList, time, visible);
      const delta = previous && aoeVoxelSnapshotDelta(previous, next);
      if (previous?.descriptor.epoch === next.descriptor.epoch) expect(delta).not.toBeNull();
      const result = delta ? incremental.acceptDelta(delta) : incremental.acceptSnapshot(next);
      expect(result).toMatchObject({ status: 'accepted' });
      expect(complete.acceptSnapshot(next)).toMatchObject({ status: 'accepted' });
      const keys = (s: RenderSnapshotV1) => s.batches.flatMap(b => b.instanceKeys).sort();
      const expected = visible.length ? shotList.map(p => 'ui:projectile:' + p.id).sort() : [];
      for (const world of [incremental, complete]) {
        const admitted = world.acceptedSnapshot()!;
        expect(keys(admitted)).toEqual(expected);
        if (expected.length) for (const p of shotList) {
          const shown = inspect(admitted, p.id), sent = inspect(next, p.id);
          expect(shown.geometry.key).toBe(sent.geometry.key);
          expect(shown.matrix).toEqual(sent.matrix);
        }
      }
      previous = next;
      return next;
    }
    try {
      const calm = check([]);
      expect(calm.resources).toHaveLength(11);
      expect(calm.resources.filter(r => r.kind === 'material')).toHaveLength(6);
      expect(calm.batches).toHaveLength(12);
      expect(check([salvo[0]]).resources).toEqual(calm.resources);
      const hidden = check(salvo, 6.5, []);
      expect(hidden.resources).toEqual(calm.resources);
      expect(hidden.batches.length).toBe(calm.batches.length);
      const first = check(salvo);
      expect(first.resources).toHaveLength(17);
      expect(first.resources.length).toBeLessThanOrEqual(first.descriptor.limits.maxResources);
      expect(first.resources.filter(r => r.kind === 'material')).toHaveLength(8);
      expect(first.resources.slice(0, calm.resources.length)).toEqual(calm.resources);
      expect(first.batches.length).toBe(calm.batches.length + 4);
      check(salvo, 6.5);
      const vanished = check(salvo, 6.5, []);
      const quiet = check([]);
      for (const { id } of salvo.slice(1)) {
        const { key } = inspect(first, id).batch;
        const empty = vanished.batches.find(b => b.key === key)!;
        const retained = quiet.batches.find(b => b.key === key)!;
        expect(retained.instanceKeys).toEqual([]);
        expect(retained.revision).toBe(empty.revision);
        if (snapshotMode === 'borrowed') expect(retained).toBe(empty);
      }
      const again = check(salvo, 7);
      expect(again.batches.map(b => b.key)).toEqual(first.batches.map(b => b.key));
      const more = salvo.map(s => ({ ...s, id: 10 + s.id, aimY: s.aimY + 3 }));
      const shared = check([...salvo, ...more], 7.25);
      expect(shared.resources).toHaveLength(first.resources.length);
      expect(shared.batches).toHaveLength(first.batches.length);
      for (const { id } of salvo) expect(inspect(shared, id).batch.instanceKeys).toHaveLength(2);
      check(more, 7.5);
      check([]);
      check([...more].reverse(), 8);
      if (snapshotMode === 'borrowed') {
        expect(again.resources).toBe(first.resources);
        expect(quiet.resources).toBe(first.resources);
      } else {
        expect(inspect(again, 2).geometry.positions).not.toBe(inspect(first, 2).geometry.positions);
      }
      adapter.resetForBridgeSwap();
      expect(check([]).resources).toEqual(calm.resources);
      check(salvo);
    } finally {
      incremental.dispose();
      complete.dispose();
    }
  });
});
