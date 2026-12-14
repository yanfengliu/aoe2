import type { Position } from 'civ-engine';
import { expect, it } from 'vitest';
import {
  allocateGroupMoveTargets, findNearestFreeUnitCellInSpiral, generateSpiralCells, type GroupMoveAllocatorContext,
} from '../../src/game/simulation/worldOccupancyAllocators';

// Independent oracle for the old clipped flood. Exact order chooses *which*
// unit takes a spot, which changes both movement and replay after that tick.
function flood(start: Position, width: number, height: number): Position[] {
  const queue = [start];
  const touched = new Set([start.y * width + start.x]);
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dy] of steps) {
      const x = queue[i].x + dx, y = queue[i].y + dy;
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      if (Math.max(Math.abs(x - start.x), Math.abs(y - start.y)) > 16) continue;
      if (!touched.has(y * width + x)) {
        touched.add(y * width + x);
        queue.push({ x, y });
      }
    }
  }
  return queue;
}

const open: GroupMoveAllocatorContext = {
  worldWidth: 120, worldHeight: 120,
  getCellStatus: (x, y) => ({ position: { x, y }, blockedBy: [], crowdedBy: [], blocked: false, freeSubcellSlots: 1 }),
};

it('visits a clipped spiral in the same order even in strips and at the search limit', () => {
  for (const [w, h] of [[1, 1], [1, 49], [43, 1], [7, 6], [18, 37], [64, 36], [120, 120]]) {
    const axis = (size: number) => [...new Set([0, Math.floor(size / 2), Math.min(size - 1, 15), size - 1])];
    for (const x of axis(w)) for (const y of axis(h)) {
      const expected = flood({ x, y }, w, h);
      const visit: Position[] = [];
      const ctx = { ...open, worldWidth: w, worldHeight: h };
      const last = findNearestFreeUnitCellInSpiral(ctx, 1, { x, y }, (_, cell) => !visit.push(cell));
      expect(last).toBeNull();
      expect(visit).toEqual(expected);
      expect(Array.from(generateSpiralCells({ x, y }, w, h))).toEqual(expected);
    }
  }
  expect(findNearestFreeUnitCellInSpiral(open, 2, { x: -1, y: 80 }, () => true)).toBeNull();
});

it('keeps the declared order and reservation capacities when only some preferences fit', () => {
  const target = { x: 0, y: 0 };
  const cells = allocateGroupMoveTargets(open, [3, 4, 7, 8], target, [
    { x: 1, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 },
  ]);
  expect(cells).toEqual([{ x: 1, y: 0 }, target, { x: 0, y: 1 }, { x: 1, y: 1 }]);
  cells[3].x = 9;
  expect(findNearestFreeUnitCellInSpiral(open, 2, target, (_, c) => c.x === 1 && c.y === 1))
    .toEqual({ x: 1, y: 1 });
});

it('does not expand a radius-16 flood for a redirect that ends immediately or a fully placed formation', () => {
  let reads = 0;
  const spot = { get x() { reads++; return 50; }, get y() { reads++; return 60; } };
  expect(findNearestFreeUnitCellInSpiral(open, 3, spot, () => true)).toEqual({ x: 50, y: 60 });
  expect(reads).toBeLessThan(20);
  reads = 0;
  const preferred = [{ x: 49, y: 60 }, { x: 51, y: 60 }];
  expect(allocateGroupMoveTargets(open, [3, 4], spot, preferred)).toEqual(preferred);
  expect(reads).toBe(0);
});
