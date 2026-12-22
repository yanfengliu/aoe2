import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RenderWorld, type RenderSnapshotV1 } from 'voxel/core';
import type { ProjectedFrameView, ProjectedProjectileView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { EMPTY_VOXEL_OVERLAYS } from '../../src/rendering/voxel/aoeVoxelOverlayParts';
import { aoeVoxelSnapshotDelta } from '../../src/rendering/voxel/aoeVoxelSnapshotDelta';

type Look = ProjectedProjectileView['visual'];
const variants = ['axe', 'scimitar', 'flame', 'musketball'] as const;
const visible = Array.from({ length: 256 }, (_, i) => i);

function snapshot(
  adapter: AoeVoxelAdapter, looks: readonly Look[], time = 2.5, visibleCells = visible, dx = 3, dy = 0,
) {
  const tick = Math.floor(time);
  const frame: ProjectedFrameView = {
    tick, seed: 'arsenal', playerId: 1, mapWidth: 16, mapHeight: 16, recentUnitDeaths: [],
    visibleCells, exploredCells: [],
    projectiles: looks.map((visual, id) => ({
      id, visual, originX: 6, originY: 6, aimX: 6 + dx, aimY: 6 + dy, launchTick: 0, impactTick: 5,
    })),
  };
  return adapter.createSnapshot([], time * 100, { ...EMPTY_VOXEL_OVERLAYS, frame, projectileAlpha: time - tick });
}

function model(frame: RenderSnapshotV1, id = 0) {
  const key = 'ui:projectile:' + id;
  const batch = frame.batches.find(b => b.instanceKeys.includes(key))!;
  const slot = batch.instanceKeys.indexOf(key);
  const pose = new Matrix4().fromArray(batch.matrices, 16 * slot);
  const scale = new Vector3().setFromMatrixScale(pose);
  const center = new Vector3().setFromMatrixPosition(pose);
  const mesh = frame.resources.find(r => r.key === batch.geometryKey);
  const material = frame.resources.find(r => r.key === batch.materialKey);
  if (mesh?.kind !== 'geometry' || material?.kind !== 'material') throw Error('Missing shot assets');
  const points = Array.from(mesh.indices, i => new Vector3().fromArray(mesh.positions, 3 * i).sub(mesh.pivot));
  const colors = Array.from(mesh.indices, i => mesh.colors?.slice(3 * i, 3 * i + 3).join(','));
  const tint = batch.colors!.slice(slot * 4, slot * 4 + 3);
  return { pose, scale, center, mesh, material, batch, points, colors, tint };
}

describe('thrown weapons, small arms and fire at play scale', () => {
  const create = () => new AoeVoxelAdapter({ models: true, snapshotMode: 'borrowed' });

  it('uses a separate solid silhouette for each weapon and round lead shot smaller than a cannonball', () => {
    const frame = snapshot(create(), [...variants, 'arrow', 'cannonball']);
    const models = variants.map((_, index) => model(frame, index));
    expect(new Set([...models, model(frame, 4)].map(m => m.mesh.key)).size).toBe(5);
    const lead = models[3], iron = model(frame, 5);
    expect(lead.scale.x).toBeLessThan(iron.scale.x * .78);
    expect(lead.scale.x).toBeGreaterThan(.075);
    expect(lead.tint[0]).toBeGreaterThan(iron.tint[0]);
    expect(lead.points.every(p => Math.abs(p.length() - .5) < .001)).toBe(true);
    for (const { pose, points, batch } of models) {
      expect(batch.animation).toBeUndefined();
      const world = points.map(p => p.applyMatrix4(pose));
      let minArea = Infinity;
      for (let i = 0; i < world.length; i += 3) {
        const [a, b, c] = world.slice(i, i + 3);
        minArea = Math.min(minArea, b.clone().sub(a).cross(c.clone().sub(a)).length());
      }
      expect(minArea).toBeGreaterThan(1e-8);
    }
  });

  it('shows a wide bearded axe above a slim haft and a curved blade above the crossguard', () => {
    const frame = snapshot(create(), ['axe', 'scimitar']);
    const axe = model(frame), blade = model(frame, 1);
    for (const weapon of [axe, blade]) {
      expect(weapon.material.vertexColors).toBe(true);
      expect(new Set(weapon.colors).size).toBeGreaterThan(10);
      expect(weapon.scale.y).toBeGreaterThan(.38);
      expect(weapon.scale.y).toBeLessThan(.7);
      expect(Math.max(...weapon.points.map(p => Math.abs(p.z)))).toBeGreaterThan(.04);
    }
    const span = (vertices: Vector3[]) => Math.max(...vertices.map(p => p.x)) - Math.min(...vertices.map(p => p.x));
    expect(span(axe.points.filter(p => p.y > .1))).toBeGreaterThan(.4);
    expect(span(axe.points.filter(p => p.y < -.1))).toBeLessThan(.19);
    const tip = blade.points.filter(p => p.y > .485);
    expect(tip.length).toBeGreaterThan(2);
    expect(span(tip)).toBeLessThan(.005);
    const mid = blade.points.filter(p => p.y > .05 && p.y < .25);
    expect(tip[0].x - Math.min(...mid.map(p => p.x))).toBeGreaterThan(.23);
    expect(span(blade.points.filter(p => p.y < -.1))).toBeGreaterThan(.29);
  });

  it.each(['axe', 'scimitar'] as const)('tumbles the %s smoothly on every heading with no pause drift', look => {
    const adapter = create();
    for (const dx of [-3, 0, 3]) for (const dy of [-3, 0, 3]) {
      if (!dx && !dy) continue;
      const at = (t: number) => model(snapshot(adapter, [look], t, visible, dx, dy));
      const a = at(2), b = at(2.5), c = at(3);
      const axis = (pose: Matrix4, column: number) => new Vector3().setFromMatrixColumn(pose, column).normalize();
      const step = axis(a.pose, 1).angleTo(axis(b.pose, 1));
      expect(step).toBeGreaterThan(.25);
      expect(step).toBeLessThan(1.2);
      expect(step).toBeCloseTo(axis(b.pose, 1).angleTo(axis(c.pose, 1)), 5);
      expect(at(2.5).pose).toEqual(b.pose);
      expect(b.center.x).toBeCloseTo(6.5 + dx / 2);
      expect(b.center.z).toBeCloseTo(6.5 + dy / 2);
      const eye = new Vector3(.612, .5, .612);
      expect(Math.abs(axis(b.pose, 2).dot(eye))).toBeGreaterThan(.18);
    }
  });

  it('sends a tapered jet with a hot core and detached cinders in the direction of flight', () => {
    const adapter = create();
    const jet = model(snapshot(adapter, ['flame']));
    expect(jet.material).toMatchObject({ shading: 'unlit', vertexColors: true });
    expect(jet.scale.z).toBeGreaterThan(jet.scale.x * 2);
    expect(jet.scale.z).toBeLessThan(1.25);
    expect(new Vector3(0, 0, 1).transformDirection(jet.pose).x).toBeCloseTo(1);
    const colors = jet.colors.map(c => c!.split(',').map(Number));
    expect(colors.some(([r, g, b]) => r > 240 && g > 210 && b > 100)).toBe(true);
    expect(colors.some(([r, g]) => r > 175 && g < 90)).toBe(true);
    expect(jet.points.some(p => p.z < -.25 && Math.hypot(p.x, p.y) > .27)).toBe(true);
    expect(model(snapshot(adapter, ['flame'], 2.75)).scale).not.toEqual(jet.scale);
    expect(model(snapshot(adapter, ['flame'])).pose).toEqual(jet.pose);
  });

  it('breaks a jet into glowing cinders within its last displayed tick at the recorded point', () => {
    const adapter = create();
    const at = (t: number) => snapshot(adapter, ['flame'], t);
    const arrival = at(5), middle = at(5.45), last = at(5.9);
    const sparks = (s: RenderSnapshotV1) => s.batches.find(b => b.key === 'aoe2:batch:moving-spark-parts')!;
    expect(sparks(arrival).instanceKeys).toHaveLength(0);
    expect(sparks(middle).instanceKeys).toHaveLength(3);
    expect(sparks(last).instanceKeys).toEqual(sparks(middle).instanceKeys);
    expect(sparks(at(5.45)).matrices).toEqual(sparks(middle).matrices);
    for (let i = 0; i < 3; i++) {
      const pose = (s: RenderSnapshotV1) => new Matrix4().fromArray(sparks(s).matrices, i * 16);
      const a = pose(middle), b = pose(last);
      expect(Math.floor(b.elements[12])).toBe(9);
      expect(Math.floor(b.elements[14])).toBe(6);
      expect(b.elements[13]).toBeGreaterThan(a.elements[13]);
      expect(b.determinant()).toBeLessThan(a.determinant());
    }
    const hit = model(arrival), shrinking = model(middle), ember = model(last);
    expect(shrinking.center).toEqual(hit.center);
    expect(ember.center).toEqual(hit.center);
    expect(shrinking.scale.z).toBeLessThan(hit.scale.z * .55);
    expect(ember.scale.z).toBeLessThan(shrinking.scale.z * .35);
    expect(ember.tint[1]).toBeLessThan(shrinking.tint[1]);
    expect(last.batches.length).toBe(arrival.batches.length);
    expect(snapshot(adapter, [], 6).batches.flatMap(b => b.instanceKeys)).toEqual([]);
    expect(snapshot(adapter, ['flame'], 3.5, []).batches.flatMap(b => b.instanceKeys)).toEqual([]);
  });

  it('keeps cinders from a fractional aim within the admitted cell, then clears them with the shot', () => {
    const adapter = create(), world = new RenderWorld();
    const sight = [6 * 16 + 9];
    const jet = (time: number) => snapshot(adapter, ['flame'], time, sight, 3.49);
    try {
      let previous = jet(5);
      expect(world.acceptSnapshot(previous).status).toBe('accepted');
      for (const t of [5.001, 5.4, 5.8, 5.999, 6]) {
        const frame = t < 6 ? jet(t) : snapshot(adapter, [], t, []);
        expect(world.acceptDelta(aoeVoxelSnapshotDelta(previous, frame)!).status).toBe('accepted');
        previous = frame;
        const shown = world.acceptedSnapshot()!;
        const cinders = shown.batches.find(b => b.key === 'aoe2:batch:moving-spark-parts')!;
        if (t === 6) expect(shown.batches.flatMap(b => b.instanceKeys)).toEqual([]);
        else {
          expect(cinders.instanceKeys.length).toBeGreaterThan(0);
          expect(cinders.instanceKeys.length).toBeLessThan(3);
          for (let i = 0; i < cinders.instanceKeys.length; i++) {
            expect(Math.floor(cinders.matrices[16 * i + 12])).toBe(9);
            expect(Math.floor(cinders.matrices[16 * i + 14])).toBe(6);
          }
        }
      }
    } finally { world.dispose(); }
  });

  it.each(['borrowed', 'detached'] as const)('keeps lazy resources and identities through salvos, fog and seeks in %s mode', snapshotMode => {
    const adapter = new AoeVoxelAdapter({ models: true, snapshotMode });
    const delta = new RenderWorld(), full = new RenderWorld();
    let prior: RenderSnapshotV1 | null = null;
    const check = (looks: readonly Look[], hidden = false) => {
      const next = snapshot(adapter, looks, hidden ? 3.5 : 2.5, hidden ? [] : visible);
      const ops = prior && aoeVoxelSnapshotDelta(prior, next);
      if (prior?.descriptor.epoch === next.descriptor.epoch) expect(ops).not.toBeNull();
      expect((ops ? delta.acceptDelta(ops) : delta.acceptSnapshot(next)).status).toBe('accepted');
      expect(full.acceptSnapshot(next).status).toBe('accepted');
      const expected = hidden ? [] : looks.map((_, id) => 'ui:projectile:' + id);
      for (const world of [delta, full]) {
        const shown = world.acceptedSnapshot()!;
        expect(shown.batches.flatMap(b => b.instanceKeys).sort()).toEqual(expected);
        if (!hidden) looks.forEach((_, id) => expect(model(shown, id).pose).toEqual(model(next, id).pose));
      }
      prior = next;
      return next;
    };
    try {
      expect(check(['arrow']).resources).toHaveLength(11);
      expect(check(variants, true).resources).toHaveLength(11);
      const axes = check(['axe', 'scimitar', 'flame']);
      expect(axes.resources).toHaveLength(14);
      check([]);
      const first = check(variants);
      expect(first.resources).toHaveLength(20);
      expect(first.batches).toHaveLength(19);
      check(variants, true);
      const again = check([...variants, ...variants, 'cannonball']);
      expect(again.resources).toEqual(first.resources);
      expect(again.batches.map(b => b.key)).toEqual(first.batches.map(b => b.key));
      adapter.resetForBridgeSwap();
      expect(check([]).resources).toHaveLength(11);
      expect(check(['cannonball']).resources).toHaveLength(17);
      check(variants);
    } finally { delta.dispose(); full.dispose(); }
  });
});
