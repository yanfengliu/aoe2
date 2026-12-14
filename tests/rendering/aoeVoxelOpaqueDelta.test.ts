// The real voxel reducer appends additions in key order and compacts removals with the last slot. Check both its
// public presentation and Three's actual instance writes while the same few keys leave, enter or change in place.
import { InstancedMesh, Scene, Vector2 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MAX_ACTIVE_INSTANCE_ANIMATIONS_V1, RenderWorld, type InstanceBatchV1, type RenderSnapshotV1 } from 'voxel/core';
import { ThreeRenderRuntime, type RendererLike } from 'voxel/three';

import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { AoeVoxelLaneBatcher } from '../../src/rendering/voxel/aoeVoxelLaneBatches';
import * as recipes from '../../src/rendering/voxel/aoeVoxelRecipeTypes';
import { makeInstanceBatch } from '../../src/rendering/voxel/aoeVoxelResources';
import { aoeVoxelSnapshotDelta } from '../../src/rendering/voxel/aoeVoxelSnapshotDelta';

class DrawCounter implements RendererLike {
  readonly domElement = { width: 320, height: 200 };
  render(): void {}
  setSize(): void {}
  setPixelRatio(): void {}
  getSize(target: Vector2): Vector2 { return target.set(320, 200); }
  getPixelRatio(): number { return 1; }
  dispose(): void {}
}

const names = ['aoe2:batch:still-matte-parts', 'aoe2:batch:terrain-metal-animated-parts'];

function part(id: number, animated = false): recipes.VoxelPart {
  return {
    key: (animated ? 'terrain:' : 'tree:') + String(id) + ':part',
    surface: animated ? 'metal' : 'matte',
    tint: 0x2288aa + id,
    centerX: id, centerY: 0.5, centerZ: 1, width: 0.75, height: 0.9, depth: 0.8, yaw: 0.1,
    ...(animated ? { animation: {
      periodMs: 1_200 + id,
      phaseRadians: id / 1_200,
      translationAmplitude: { x: 0.1, y: 0.01, z: 0 },
      rotationAmplitude: { x: 0.05, y: 0, z: 0 },
      scaleAmplitude: { x: 0.02, y: 0, z: 0 },
    } } : {}),
  };
}

function generator() {
  const template = new AoeVoxelAdapter().createSnapshot([]);
  const lanes = new AoeVoxelLaneBatcher();
  let revision = 0;
  return (still: recipes.VoxelPart[], terrain: recipes.VoxelPart[], version = revision + 1): RenderSnapshotV1 => ({
    ...template, revision: ++revision,
    batches: lanes.batches({ terrain: { version, parts: terrain }, still: { version, parts: [still] }, moving: [] }, revision),
  });
}

const lane = (snapshot: RenderSnapshotV1, name: string) => snapshot.batches.find((batch) => batch.key === name)!;

function values(batch: InstanceBatchV1) {
  const { revision: _revision, ...contents } = batch;
  return contents;
}

// These centres are one unit apart and their animation is much smaller than that. Compare what was
// presented by centre, independent of the physical slot chosen by the renderer after a removal.
function posedBuffers(scene: Scene, name: string): Float32Array {
  const mesh = scene.getObjectByName(name) as InstancedMesh;
  expect(mesh).toBeInstanceOf(InstancedMesh);
  const matrices = mesh.instanceMatrix.array;
  const colors = mesh.instanceColor!.array;
  const slots = Array.from({ length: mesh.count }, (_, index) => index);
  slots.sort((a, b) => matrices[a * 16 + 12]! - matrices[b * 16 + 12]!);
  const posed = new Float32Array(19 * slots.length);
  slots.forEach((slot, i) => {
    posed.set(matrices.subarray(slot * 16, slot * 16 + 16), i * 19);
    posed.set(colors.subarray(slot * 3, slot * 3 + 3), i * 19 + 16);
  });
  return posed;
}

describe('opaque fog-edge deltas', () => {
  it('admits sparse births, removal swaps, reappearances and edits with exact ordered data and few real uploads', () => {
    const world = new RenderWorld();
    const scene = new Scene();
    const runtime = new ThreeRenderRuntime({ renderer: new DrawCounter(), scene, width: 320, height: 200 });
    const fullScene = new Scene();
    const full = new ThreeRenderRuntime({ renderer: new DrawCounter(), scene: fullScene, width: 320, height: 200 });
    const next = generator();
    // Span several renderer pages. The new keys sort between retained keys, exercising mixed adds and removes.
    const trees = Array.from({ length: 320 }, (_, index) => part(index + 100));
    const animatedParts = trees.map((_, index) => part(index + 100, true));
    let previous = next(trees.slice(1), animatedParts.slice(1));
    // The removed slot always precedes these two; each step edits one field on each retained part.
    const target = 316;
    let tree = trees[target]!;
    let ornament = animatedParts[target]!;
    try {
      expect(world.acceptSnapshot(previous).status).toBe('accepted');
      for (const renderer of [runtime, full]) {
        expect(renderer.acceptSnapshot(previous).status).toBe('accepted');
        renderer.frame({ nowMs: 0, deltaMs: 0, frameIndex: 0 });
      }
      const matrices = vi.spyOn(recipes, 'matrixForPart');
      try {
        for (let i = 1; i <= 12; i += 1) {
          const exclude = i === 12 ? 0 : i * 27;
          const changed = trees.filter((_, k) => k !== exclude);
          const ornaments = animatedParts.filter((_, k) => k !== exclude);
          tree = i % 2 ? { ...tree, centerZ: i / 2 } : { ...tree, tint: 0xbbbbbb + i };
          const channel = [
            { periodMs: 1_500 + i }, { phaseRadians: 0.25 * i },
            { translationAmplitude: { x: 0.005 * i, y: 0, z: 0 } },
            { rotationAmplitude: { x: 0, y: 0.005 * i, z: 0 } },
            { scaleAmplitude: { x: 0, y: 0, z: 0.005 * i } },
          ][i % 5]!;
          ornament = { ...ornament, animation: { ...ornament.animation!, ...channel } };
          changed[target - 1] = tree;
          ornaments[target - 1] = ornament;
          matrices.mockClear();
          const current = next(changed, ornaments);
          expect(matrices.mock.calls.length, 'only the two new and two revised parts can need matrices').toBeLessThanOrEqual(4);
          const delta = aoeVoxelSnapshotDelta(previous, current)!;
          expect(delta.operations).toHaveLength(2);
          for (const op of delta.operations) {
            if (op.op !== 'patch-batch-instances') throw new Error('Fog should not resend a lane.');
            expect(names).toContain(op.key);
            expect(op.removeInstanceKeys).toHaveLength(1);
            expect(op.upserts.instanceKeys).toHaveLength(2);
          }
          expect(world.acceptDelta(delta).status).toBe('accepted');
          const accepted = world.acceptedSnapshot()!;
          for (const name of names) expect(values(lane(accepted, name))).toEqual(values(lane(current, name)));
          const before = runtime.metrics();
          expect(runtime.acceptDelta(delta).status).toBe('accepted');
          expect(full.acceptSnapshot(current).status).toBe('accepted');
          const draw = { nowMs: i * 16, deltaMs: 16, frameIndex: i };
          runtime.frame(draw);
          full.frame(draw);
          // Per lane Three re-presents the swapped slot, the new tail and the one edited slot.
          const after = runtime.metrics();
          expect(after.instancePresentationMatrixWrites - before.instancePresentationMatrixWrites).toBe(6);
          expect(after.instancePresentationColorWrites - before.instancePresentationColorWrites).toBe(6);
          expect(after.animationMatrixUpdates - before.animationMatrixUpdates).toBe(ornaments.length);
          for (const name of names) expect(posedBuffers(scene, name)).toEqual(posedBuffers(fullScene, name));
          previous = current;
        }
      } finally { matrices.mockRestore(); }
    } finally { world.dispose(); runtime.dispose(); full.dispose(); }
  });

  it('keeps unaffected opaque lanes when only another surface changes', () => {
    const next = generator();
    const trees = [part(1), part(2)];
    const ornaments = [part(3, true), part(4, true)];
    const thirdTile = part(5);
    const before = next(trees, ornaments);
    const after = next([...trees].reverse(), [thirdTile, ...ornaments].reverse());
    for (const key of names) expect(lane(after, key)).toEqual(lane(before, key));
    expect(aoeVoxelSnapshotDelta(before, after)!.operations).toMatchObject([
      { op: 'put-batch', batch: { key: 'aoe2:batch:terrain-matte-parts', instanceKeys: [thirdTile.key] } },
    ]);
  });

  it('still admits or declines a whole animated identity when moving parts tip the global budget', () => {
    const limit = MAX_ACTIVE_INSTANCE_ANIMATIONS_V1;
    const lanes = new AoeVoxelLaneBatcher();
    const terrain = Array.from({ length: limit - 2 }, (_, i) => part(i, true));
    const pair = [{ ...part(2, true), key: 'z:body' }, { ...part(3, true), key: 'z:hands' }];
    const moving = { ...part(1, true), key: 'a:wheel' };
    const parts = { terrain: { version: 1, parts: terrain }, still: { version: 1, parts: [pair] } };
    const frames = [[], [moving], [moving], []];
    for (const [i, actors] of frames.entries()) {
      const batches = lanes.batches({ ...parts, moving: actors }, i + 1);
      const animated = batches.flatMap((batch) => batch.animation ? batch.instanceKeys : []);
      expect(animated.length).toBe(actors.length ? limit - 1 : limit);
      expect(animated.filter((key) => key.startsWith('z:'))).toEqual(actors.length ? [] : pair.map((p) => p.key));
      expect(batches.flatMap((batch) => batch.instanceKeys)).toHaveLength(limit + actors.length);
      if (i === 2) {
        // An identity left static at the budget boundary should keep its batch and matrix on the next frame.
        const still = batches.find((batch) => batch.key === 'aoe2:batch:still-metal-parts')!;
        expect(still.revision).toBe(2);
      }
    }
  });

  it('packs all channels, preserving empty and inactive animation slots', () => {
    const inactive = part(0);
    const base = part(1, true);
    const active = { ...base, animation: {
      ...base.animation!, phaseRadians: -0,
      translationAmplitude: { x: 1, y: 2, z: 3 },
      rotationAmplitude: { x: 4, y: 5, z: 6 },
      scaleAmplitude: { x: 7, y: 8, z: 9 },
    } };
    const packed = (parts: recipes.VoxelPart[]) => makeInstanceBatch('mixed', 'metal', true, parts, 1).animation;
    expect(packed([])).toBeUndefined();
    expect(packed([inactive])).toBeUndefined();
    expect(packed([inactive, active, inactive])).toEqual({
      schemaVersion: 'voxel.instance-transform-animation/1',
      periodsMs: new Float32Array([0, active.animation.periodMs, 0]),
      phasesRadians: new Float32Array([0, -0, 0]),
      translationAmplitudes: new Float32Array([0, 0, 0, 1, 2, 3, 0, 0, 0]),
      rotationAmplitudesRadians: new Float32Array([0, 0, 0, 4, 5, 6, 0, 0, 0]),
      scaleAmplitudes: new Float32Array([0, 0, 0, 7, 8, 9, 0, 0, 0]),
    });
  });

  it('never combines poses from a failed build with the preceding packed matrices', () => {
    const next = generator();
    const tree = part(1);
    const ornament = part(3, true);
    const changed = { ...ornament, centerZ: 9 };
    next([tree], [ornament], 1);
    expect(() => next([tree, tree], [changed], 2)).toThrow(/Duplicate voxel instance/);
    const retried = next([tree], [changed], 2);
    expect(lane(retried, names[1]!).matrices[14]).toBe(changed.centerZ);
  });

  it('never trusts an incompatible material, unsupported ordering or changed layout as an opaque patch', () => {
    const next = generator();
    const original = Array.from({ length: 16 }, (_, i) => part(i));
    const before = next(original, []);
    const after = next(original.slice(1), []);
    const name = names[0]!;
    const batch = lane(after, name);
    const changeLane = (override: Partial<InstanceBatchV1>) => ({
      ...after, batches: after.batches.map((b) => b === batch ? { ...batch, ...override } : b),
    });
    const cases = [
      { ...after, resources: after.resources.map((resource) => resource.key === batch.materialKey
        ? { ...resource, transparent: true, revision: 2 } : resource) },
      { ...after, resources: after.resources.filter((resource) => resource.key !== batch.materialKey) },
      changeLane({ instanceKeys: [...batch.instanceKeys].reverse() }),
      changeLane({ instanceKeys: [...batch.instanceKeys.slice(0, -2), 'new:z', 'new:a'] }),
      changeLane({ instanceKeys: [...batch.instanceKeys.slice(0, -1), batch.instanceKeys[0]!] }),
      changeLane({ colors: undefined }),
      changeLane({ presentation: { castShadow: true, receiveShadow: false } }),
    ];
    for (const current of cases) {
      expect(aoeVoxelSnapshotDelta(before, current)!.operations).toContainEqual({ op: 'put-batch', batch: lane(current, name) });
    }
  });

  it('keeps all cached buffers private across a repeat, a hide and a reappearance', () => {
    const a = generator();
    const b = generator();
    const trees = Array.from({ length: 5 }, (_, i) => part(i));
    const ornaments = Array.from({ length: 5 }, (_, i) => part(i, true));
    for (const [version, from] of [[1, 0], [1, 0], [2, 1], [3, 0]] as const) {
      const still = trees.slice(from);
      const animatedParts = ornaments.slice(from);
      const current = a(still, animatedParts, version);
      expect(current).toEqual(b(still, animatedParts, version));
      for (const name of names) {
        const batch = lane(current, name);
        (batch.instanceKeys as string[]).fill('tampered');
        batch.matrices.fill(99);
        batch.colors!.fill(0);
        batch.animation?.periodsMs.fill(33);
        batch.animation?.phasesRadians.fill(17);
        batch.animation?.translationAmplitudes.fill(15);
        batch.animation?.rotationAmplitudesRadians.fill(23);
        batch.animation?.scaleAmplitudes.fill(18);
      }
    }
  });
});
