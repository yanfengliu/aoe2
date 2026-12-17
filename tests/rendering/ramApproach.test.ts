import { describe, expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { unitTravelSample } from '../../src/rendering/displayedUnitSpacing';
import { AoeVoxelEntityPreparer } from '../../src/rendering/voxel/aoeVoxelEntityPrep';

const house: ProjectedEntityView = {
  id: 1, generation: 0, kind: 'building', layer: 'building', entityType: 'house', owner: 2,
  x: 14, y: 16, tint: 0xffffff, size: 1, footprintWidth: 2, footprintHeight: 2,
  visualVariant: 'default', selected: false, currentHp: 500, maxHp: 550, isMemory: false,
};
const center = { x: 14.5, y: 16.5 };
function ram(x: number, y: number, entityType: 'battering-ram' | 'capped-ram' | 'siege-ram' = 'battering-ram'): ProjectedEntityView {
  const dx = center.x - x, dy = center.y - y, r = Math.hypot(dx, dy);
  return {
    ...house, entityType, x, y, id: 2, owner: 1, kind: 'unit', layer: 'unit',
    footprintWidth: 1, footprintHeight: 1, contactFacing: [dx / r, dy / r],
    attackAnimation: { tick: 1, sourceX: x, sourceY: y, targetX: center.x, targetY: center.y },
  };
}

function distanceToFace({ x, y }: ProjectedEntityView) {
  const dx = Math.abs(center.x - x), dy = Math.abs(center.y - y);
  return Math.hypot(dx, dy) * (1 - 1 / Math.max(dx, dy));
}

// The same house was swallowing the west ram while the one approaching
// from the east swung outside the wall. Use the actual fine-grid berths.
describe('ram contact on all four faces', () => {
  for (const type of ['battering-ram', 'capped-ram', 'siege-ram'] as const) {
    it(type + ' plants its wheels at the same reach on impact, at rest and on a fresh load', () => {
      const distances: number[] = [];
      for (const [x, y] of [[13.75, 16], [16.75, 16], [14.75, 15], [14.75, 18]] as const) {
        const scene = createDisplayedPositionSmoother();
        const crew = new AoeVoxelEntityPreparer(true);
        const hit = Object.freeze(ram(x, y, type));
        const waiting = { ...hit, attackAnimation: undefined };
        const contact = scene.apply([hit, house], 1, 0)[0]!;
        distances.push(distanceToFace(contact));
        expect(unitTravelSample(contact)).toBe(hit);
        for (const [clock, state] of [[1, hit], [4, hit], [12, waiting]] as const) {
          const frame = scene.apply([state, house], clock, 0);
          const view = frame[0]!;
          expect(view.x).toBeCloseTo(contact.x);
          expect(view.y).toBeCloseTo(contact.y);
          const pose = crew.prepare(frame, clock * 100).entities.find(e => e.entity.id === state.id)!.animationState!;
          expect(pose.locomotionWeight).toBe(0);
          const radius = Math.hypot(center.x - view.x, center.y - view.y);
          expect(pose.directionX).toBeCloseTo((center.x - view.x) / radius);
          expect(pose.directionZ).toBeCloseTo((center.y - view.y) / radius);
        }
        const loaded = createDisplayedPositionSmoother().apply([waiting, house], 12, 0)[0]!;
        expect(loaded.x).toBeCloseTo(contact.x);
        expect(loaded.y).toBeCloseTo(contact.y);
      }
      expect(Math.min(...distances)).toBeGreaterThan(.75);
      expect(Math.max(...distances)).toBeLessThan(1.2);
      expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(.001);
    });
  }
});

it('needs public contact with the actual building and leaves other units alone', () => {
  const move = (view: ProjectedEntityView, target = house) =>
    createDisplayedPositionSmoother().apply([target, view], 1, 0)[1]!;
  const at = ram(13.75, 16);
  const unwitnessed = { ...at, contactFacing: undefined, attackAnimation: undefined };
  expect(move(unwitnessed)).toBe(unwitnessed);
  expect(move(at, { ...house, isMemory: true })).toBe(at);
  expect(move(at, { ...house, x: 17 })).toBe(at);
  expect(move(at, { ...house, owner: at.owner })).toBe(at);
  const soldier = { ...at, entityType: 'militia' as const };
  expect(move(soldier)).toBe(soldier);
  const rival = { ...at, contactFacing: undefined };
  expect(move(rival).contactFacing).toBeUndefined();
  expect(move(rival).x).toBeCloseTo(move(at).x);
  const cancelled = { ...rival, attackAnimation: { ...rival.attackAnimation!, cancelTick: 1 } };
  expect(move(cancelled)).toBe(cancelled);
});

it('holds the last strike while a house falls and releases it on movement or ID reuse', () => {
  const at = ram(13.75, 16);
  const hit = { ...at, contactFacing: undefined };
  const stopped = { ...hit, attackAnimation: undefined };
  const smoother = createDisplayedPositionSmoother();
  const frame = {
    playerId: 2, tick: 1, seed: 'after', mapWidth: 60, mapHeight: 36, visibleCells: [], exploredCells: [],
    recentUnitDeaths: [], recentBuildingLosses: [{ tick: 1, building: house }], projectiles: [],
  };
  const last = smoother.apply([hit], 1, 0, frame)[0]!;
  expect(distanceToFace(last)).toBeGreaterThan(.75);
  const later = smoother.apply([stopped], 15, 0)[0]!;
  expect(later.x).toBeCloseTo(last.x);
  expect(later.y).toBeCloseTo(last.y);
  const departing = { ...stopped, x: 11.25 };
  smoother.apply([departing], 32, 0);
  expect(smoother.apply([departing], 43, 0)[0]).toEqual(departing);
  smoother.apply([hit, house], 60, 0);
  const recycled = { ...stopped, generation: 1 };
  expect(smoother.apply([recycled], 61, 0)[0]).toBe(recycled);
  expect(smoother.apply([stopped], 0, 0)[0]).toBe(stopped);
  const stale = { ...frame, recentBuildingLosses: [{ tick: 0, building: house }] };
  expect(createDisplayedPositionSmoother().apply([hit], 1, 0, stale)[0]).toBe(hit);
});
