import { describe, expect, it } from 'vitest';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { joinProjectedEntityLists, knownProjectedEntityLists } from '../../src/game/simulation/projectedEntityLists';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelEntityPreparer } from '../../src/rendering/voxel/aoeVoxelEntityPrep';
import { worldToIso } from '../../src/rendering/isometricProjection';

function villager(id: number, x = 8, y = 4): ProjectedEntityView {
  return {
    id, generation: 1, kind: 'unit', layer: 'unit', entityType: 'villager', owner: 1, x, y,
    tint: 0x0033ff, size: 0.72, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    selected: false, currentHp: 25, maxHp: 25, isMemory: false,
  };
}

const feet = (view: ProjectedEntityView) => worldToIso(view.x + 0.5, view.y + 0.5);
function minimumGap(views: ProjectedEntityView[]) {
  const points = views.map(feet);
  return Math.min(...points.flatMap((p, i) => points.slice(i + 1).map(q => Math.hypot(p.x - q.x, p.y - q.y))));
}

describe('visible troops sharing ground (§12.6)', () => {
  it('leaves room between two hats even on one travel sample', () => {
    const fighters = [villager(3), { ...villager(7), owner: 2 }];
    const shown = createDisplayedPositionSmoother().apply(fighters, 230, 0);
    expect(Math.abs(feet(shown[0]!).x - feet(shown[1]!).x)).toBeGreaterThan(12);
    expect(shown.every(u => Math.abs(u.x - 8) < 0.5 && Math.abs(u.y - 4) < 0.5)).toBe(true);
    expect(fighters.map(f => f.x)).toEqual([8, 8]);
  });

  it('separates a full set in either input order and after a rewind, with bounded movement', () => {
    const same = Array.from({ length: 16 }, (_, i) => Object.freeze(villager(300 + i)));
    const scene = createDisplayedPositionSmoother();
    const shown = scene.apply(same, 310, 0.5);
    expect(minimumGap(shown)).toBeGreaterThan(4);
    expect(shown.every(u => Math.abs(u.x - 8) < 0.5 && Math.abs(u.y - 4) < 0.5)).toBe(true);
    expect(scene.apply([...same].reverse(), 310, 0.5).reverse()).toEqual(shown);
    scene.apply([villager(302, 12, 9)], 320, 0);
    expect(scene.apply(same, 310, 0.5)).toEqual(shown);
  });

  it('gives every worker a distinct root at a narrow farm entrance', () => {
    // 13 slots, but just 7 fine positions as workers enter and leave a farm.
    const poses = [
      [1, 0], [2, 1], [1, 0], [1, 0], [2, 0], [0, 0], [0, 0],
      [3, 2], [2, 2], [2, 0], [1, 0], [0, 3], [1, 0],
    ] as const;
    const units = poses.map(([x, y], i) => villager(i, 45 + x / 4, 24 + y / 4));
    const shown = createDisplayedPositionSmoother().apply(units, 30000, 0);
    expect(minimumGap(shown)).toBeGreaterThan(5);
    expect(shown.map(e => e.id)).toEqual(units.map(e => e.id));
  });

  it('lets two workers pass through a shared fine position without jumping to the other side', () => {
    const scene = createDisplayedPositionSmoother({ delayTicksFor: () => 1 });
    let previous = scene.apply([villager(7, 7.5), villager(22, 8.5)], 0, 0);
    let largestStep = 0;
    let closest = Infinity;
    for (let t = 1; t <= 5; t++) {
      const offset = Math.min(4, t) * 0.25;
      const sameTick = [villager(7, 7.5 + offset), villager(22, 8.5 - offset)];
      for (let i = 0; i < 12; i++) {
        const shown = scene.apply(sameTick, t, i / 12);
        closest = Math.min(closest, minimumGap(shown));
        for (let n = 0; n < 2; n++) {
          const a = feet(previous[n]!), b = feet(shown[n]!);
          largestStep = Math.max(largestStep, Math.hypot(b.x - a.x, b.y - a.y));
        }
        previous = shown;
      }
    }
    expect(largestStep).toBeLessThan(2.5);
    expect(closest).toBeGreaterThan(7);
    expect(previous[0]!.x).toBe(8.5);
  });

  it('settles in and out of a stopped pair without a jump or drift on re-sync', () => {
    const scene = createDisplayedPositionSmoother({ delayTicksFor: () => 1 });
    let previous = scene.apply([villager(10, 7.5), villager(23)], 4, 0);
    let longest = 0;
    let closest = Infinity;
    for (let t = 5; t <= 16; t++) {
      const same = [villager(10, t === 5 ? 7.75 : t < 12 ? 8 : t === 12 ? 8.25 : 8.5), villager(23)];
      for (let i = 0; i < 6; i++) {
        const shown = scene.apply(same, t, i / 6);
        expect(scene.apply(same, t, i / 6)).toEqual(shown);
        closest = Math.min(closest, minimumGap(shown));
        for (let n = 0; n < 2; n++) {
          const a = feet(previous[n]!), b = feet(shown[n]!);
          longest = Math.max(longest, Math.hypot(b.x - a.x, b.y - a.y));
        }
        previous = shown;
      }
    }
    expect(longest).toBeLessThan(4);
    expect(closest).toBeGreaterThan(6);
    expect(previous[0]!.x).toBe(8.5);
  });

  it('keeps a delivery queue steady as a villager crosses it and turns', () => {
    // Thirteen ticks from an Arena save, including six arrivals on the
    // same fine position. A late correction once moved a hat 4.8px in
    // one frame after the solver had already smoothed the neighbours.
    const queue = [
      [2243, 2, -1], [2683, 2, -1], [2716, 1, 0],
      ...[2245, 2391, 2660, 2669, 2671, 2721].map(id => [id, 2, 0]),
      [2691, 3, 0], [2723, 0, 1], [2695, 3, 1],
      [2462, 2, 2], [2658, 2, 2], [2664, 2, 2], [2699, 3, 2],
    ].map(([id, x, y]) => villager(id!, 12 + x! / 4, 8 + y! / 4));
    const scene = createDisplayedPositionSmoother();
    let previous: ProjectedEntityView[] = [];
    let jump = 0, gap = Infinity;
    for (let t = 28; t <= 40; t++) {
      const guest = villager(2192, t === 28 ? 12.25 : 12.5, t < 35 ? 8 : t < 38 ? 7.75 : 7.5);
      for (let i = 0; i < 6; i++) {
        const shown = scene.apply([...queue, guest], t, i / 6);
        gap = Math.min(gap, minimumGap(shown));
        previous.forEach((unit, j) => {
          const a = feet(unit), b = feet(shown[j]!);
          jump = Math.max(jump, Math.hypot(b.x - a.x, b.y - a.y));
        });
        previous = shown;
      }
    }
    expect(jump).toBeLessThan(4);
    expect(gap).toBeGreaterThan(5);
  });

  it('draws the same crossing with or without unrelated distant units sharing a cell', () => {
    const town = createDisplayedPositionSmoother({ delayTicksFor: () => 1 });
    const field = createDisplayedPositionSmoother({ delayTicksFor: () => 1 });
    for (let t = 0; t < 4; t++) {
      const group = [villager(1, 8 + 0.25 * t), villager(2, 9 - 0.25 * t)];
      for (let i = 0; i < 12; i++) {
        const shown = town.apply([...group, villager(9, 20), villager(8, 20)], t, i / 12);
        expect(shown.slice(0, 2)).toEqual(field.apply(group, t, i / 12));
      }
    }
  });

  it('keeps the hammer down until a builder can reach the assigned wall', () => {
    const job = { ...villager(8), activeVerb: 'building' as const, workTarget: { id: 99, generation: 1 } };
    const site: ProjectedEntityView = {
      ...villager(99), kind: 'building', layer: 'building', entityType: 'house',
      footprintWidth: 2, footprintHeight: 2, x: 9,
    };
    for (const [target, weight] of [
      [site, 1], [{ ...site, x: 16 }, 0], [{ ...site, isMemory: true }, 0], [{ ...site, generation: 2 }, 0],
    ] as const) {
      const scene = createDisplayedPositionSmoother();
      const rig = new AoeVoxelEntityPreparer(true);
      for (let tick = 0; tick < 14; tick++) {
        const frame = scene.apply([job, target], tick, 0);
        const worker = rig.prepare(frame, tick * 100).entities.find(e => e.entity.id === job.id)!;
        expect(worker.animationState!.workWeight).toBe(weight);
      }
    }
  });

  it.each(['working', 'attacking'])('keeps a stationary %s unit facing its job as a walker passes', action => {
    const scene = createDisplayedPositionSmoother({ delayTicksFor: () => 1 });
    const rig = new AoeVoxelEntityPreparer(true);
    let shifted = 0;
    for (let t = 0; t <= 3; t++) {
      const stationary: ProjectedEntityView = action === 'working'
        ? { ...villager(8), activeVerb: 'building' }
        : { ...villager(8), attackAnimation: { tick: 1, sourceX: 8, sourceY: 4, targetX: 8, targetY: 3 } };
      for (let i = 0; i < 6; i++) {
        const frame = scene.apply([stationary, villager(10, 7.5 + t * 0.25)], t, i / 6);
        const [worker, walker] = rig.prepare(frame, (t + i / 6) * 100).entities;
        if (t < 1 || (frame[0]!.x === 8 && frame[0]!.y === 4)) continue;
        shifted++;
        expect(worker!.entity).toBe(frame[0]);
        expect(walker!.animationState!.mode).toBe('moving');
        if (action === 'working') {
          expect(worker!.animationState).toMatchObject({ mode: 'idle', workWeight: 1, speedWorldUnitsPerSecond: 0 });
        } else {
          expect(worker!.animationState).toMatchObject({ mode: 'attacking', directionX: 0, directionZ: -1 });
        }
      }
    }
    expect(shifted).toBeGreaterThan(4);
  });

  it('ignores memories and scenery, preserves terrain sharing and releases a missing neighbour', () => {
    const a = villager(4), b = villager(5);
    const tree: ProjectedEntityView = { ...villager(6), layer: 'resource', kind: 'resource', entityType: 'tree' };
    const memory = { ...b, isMemory: true };
    const terrain: ProjectedEntityView[] = [{ ...a, id: 11, layer: 'terrain', kind: 'tile', entityType: 'grass' }];
    const scene = createDisplayedPositionSmoother();
    const first = scene.apply(joinProjectedEntityLists(terrain, [a, b, tree]), 500, 0);
    expect(knownProjectedEntityLists(first)?.terrain).toBe(terrain);
    expect(first[1]).not.toBe(a);
    expect(first[3]).toBe(tree);
    const next = scene.apply(joinProjectedEntityLists(terrain, [a, memory, tree]), 500, 0);
    expect(next[1]).toBe(a);
    expect(next[2]).toBe(memory);
    expect(next[3]).toBe(tree);
  });
});
