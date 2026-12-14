import { describe, expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelEntityPreparer } from '../../src/rendering/voxel/aoeVoxelEntityPrep';
import { pointInConvexPolygon, voxelPartIsoPolygonAtTime, voxelPartWorldCorners, voxelPartMaxY } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { findPreparedVoxelEntitiesAtIsoPoint, prepareVoxelHitEntity } from '../../src/rendering/voxel/aoeVoxelHitProxy';
import { modelHull } from '../../src/rendering/foundry/modelShape';
import { makePart, matrixForPart, type VoxelPart } from '../../src/rendering/voxel/aoeVoxelRecipeTypes';
import { createUnitParts } from '../../src/rendering/voxel/aoeVoxelUnitRecipes';

const villager: ProjectedEntityView = {
  id: 4, generation: 1, kind: 'unit', layer: 'unit', entityType: 'villager', owner: 1,
  x: 2, y: 6, size: .48, tint: 0x4488ff, footprintWidth: 1, footprintHeight: 1,
  selected: false, visualVariant: 'default', currentHp: 25, maxHp: 25, isMemory: false,
};

describe('work avoided during display', () => {
  it('reuses idle proxies but samples motion afresh and drops absent or changed views', () => {
    const preparer = new AoeVoxelEntityPreparer();
    const frame = (e: ProjectedEntityView, ms: number) => preparer.prepare([e], ms).entities[0]!;
    const a = frame(villager, 0);
    const b = frame({ ...villager }, 116);
    expect(b.animationState!.gaitPhaseRadians).toBe(a.animationState!.gaitPhaseRadians);
    expect(b.parts).toBe(a.parts);
    expect(b.animationState?.workPhase).not.toBe(a.animationState?.workPhase);
    const changed = frame({ ...villager, tint: 0xf04646 }, 201);
    expect(changed.parts).not.toBe(a.parts);
    preparer.prepare([], 300);
    const fresh = frame(villager, 400);
    expect(fresh.parts).not.toBe(a.parts);
    const moved = frame({ ...villager, x: 2.1 }, 520);
    expect(moved.parts).not.toBe(fresh.parts);
    let time = 610;
    for (const verb of ['building', 'chopping', 'mining', 'gathering', 'foraging'] as const) {
      const atWork = { ...villager, activeVerb: verb };
      for (let n = 0; n < 4; n++) {
        const item = frame(atWork, time);
        time += 250;
        expect(item.parts).toEqual(createUnitParts(atWork, item.identity, item.ground, item.animationState));
      }
    }
  });

  it.each([true, false])('keeps a working model outline while sampling the pose, sun map %s', (sun) => {
    const prep = new AoeVoxelEntityPreparer(true);
    prep.useSunMap(sun);
    const worker = { ...villager, activeVerb: 'chopping' as const };
    const frame = (e: ProjectedEntityView, ms: number) => {
      const item = prep.prepare([e], ms).entities[0]!;
      // Compare every slab, optional projected shadows, and the resulting hit state.
      const rebuilt = modelHull(e, item.identity, item.ground, undefined, item.animationState, item.animal, !prep.usesSunMap)!;
      expect(item.parts).toEqual(rebuilt);
      expect(prepareVoxelHitEntity(e, item.parts)).toEqual(prepareVoxelHitEntity(e, rebuilt));
      return item;
    };
    const a = frame(worker, 0);
    const b = frame({ ...worker }, 116);
    expect(b.animationState!.workPhase).not.toBe(a.animationState!.workPhase);
    expect(b.parts).toBe(a.parts);
    expect(b.parts.some(part => part.surface === 'shadow')).toBe(!sun);
    const moved = { ...worker, x: 2.1 };
    const c = frame(moved, 184);
    expect(c.parts).not.toBe(a.parts);
    // Even after stopping, motion smoothing can change the heading at the same x and y.
    for (const ms of [202, 218, 251, 323, 416]) frame(moved, ms);
    const changed = frame({ ...moved, selected: true }, 510);
    expect(changed.parts).not.toBe(c.parts);
    const back = frame(worker, 711);
    prep.useSunMap(!sun);
    const switched = frame(worker, 727);
    expect(switched.parts).not.toBe(back.parts);
    expect(switched.parts.some(part => part.surface === 'shadow')).toBe(sun);
    prep.prepare([], 740);
    expect(frame(worker, 760).parts).not.toBe(switched.parts);
    prep.reset();
    expect(frame(worker, 0).parts).not.toBe(a.parts);
  });

  it('allows a boar to finish its stride while preserving its stationary outline and invalidating a fall', () => {
    const prep = new AoeVoxelEntityPreparer(true);
    const boar: ProjectedEntityView = { ...villager, kind: 'resource', layer: 'resource',
      entityType: 'boar', owner: null, wildlifeAlive: true };
    const frame = (e: ProjectedEntityView, ms: number) => prep.prepare([e], ms).entities[0]!;
    frame(boar, 0);
    const stop = { ...boar, y: 6.2 };
    const a = frame(stop, 80);
    const b = frame(stop, 140);
    expect(b.animal!.moving).toBeLessThan(a.animal!.moving);
    expect(b.parts).toBe(a.parts);
    const fallen = frame({ ...stop, wildlifeAlive: false }, 180);
    expect(fallen.parts).not.toBe(b.parts);
    expect(fallen.visualTop).toBeLessThan(b.visualTop);
  });

  it('preserves part validation, including the name and order of failures', () => {
    const keys = ['centerX', 'centerY', 'centerZ', 'width', 'height', 'depth'];
    for (const [index, key] of keys.entries()) {
      const part = (value: number) => {
        const a = [1, 2, 3, 4, 5, 6] as [number, number, number, number, number, number];
        a.fill(value, index);
        return makePart(villager, 'id', 'shape', 'matte', 0xffffff, ...a);
      };
      for (const value of [NaN, Infinity, -Infinity]) {
        expect(() => part(value)).toThrow(key + (index < 3 ? ' must be finite.' : ' must be a positive finite number.'));
      }
      if (index >= 3) for (const value of [-1, 0, -0]) expect(() => part(value)).toThrow(key);
    }
  });

  it('uses canonical zero in both depth axes so byte comparisons stay stable', () => {
    const part = createUnitParts(villager, '4:1', 0)[0]!;
    const flat = { ...part, roll: 0, pitch: 0, pitchHeadingRadians: undefined };
    expect(matrixForPart({ ...flat, yaw: -0 })).toEqual(matrixForPart({ ...flat, yaw: 0 }));
  });

  it('matches projected corners for tilted and sheared parts and exact animated hit polygons', () => {
    const part: VoxelPart = {
      key: 'part', surface: 'matte', tint: 0xc9c6a3, centerX: -2.7, centerY: .71, centerZ: 3.12,
      width: .34, height: .41, depth: .12,
      animation: { periodMs: 625, phaseRadians: 1.46,
        rotationAmplitude: { x: 1.53, y: .27, z: -3 },
        translationAmplitude: { x: .51, y: .29, z: -.41 },
        scaleAmplitude: { x: .12, y: .39, z: .52 } },
    };
    for (let n = 0; n < 22; n++) {
      const shape = { ...part, yaw: n * .51, pitch: n % 3 ? .143 * n : 0, roll: n % 3 ? n * .12 : 0,
        pitchHeadingRadians: n % 2 ? undefined : n * .27,
        groundAxes: n % 5 ? undefined : { x: { x: 1.24, z: -.51 }, z: { x: .61, z: .45 } } };
      expect(voxelPartMaxY(shape)).toBeCloseTo(Math.max(...voxelPartWorldCorners(shape).map(v => v.y)), 12);
      const hit = prepareVoxelHitEntity(villager, [shape]);
      const time = n * 63;
      const polygon = voxelPartIsoPolygonAtTime(shape, time);
      for (const point of [...polygon, { x: 0, y: -400 }, { x: -189, y: -22 }]) {
        const result = findPreparedVoxelEntitiesAtIsoPoint([hit], point.x, point.y, 'selection', time);
        expect(result.length > 0).toBe(pointInConvexPolygon(point, polygon));
      }
      expect(matrixForPart(shape).every(Number.isFinite)).toBe(true);
    }
  });
});
