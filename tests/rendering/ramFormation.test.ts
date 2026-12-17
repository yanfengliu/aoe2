import { expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { unitTravelSample } from '../../src/rendering/displayedUnitSpacing';
import { displayedRam } from '../../src/rendering/displayedRam';

const house: ProjectedEntityView = {
  id: 1, generation: 0, kind: 'building', layer: 'building', entityType: 'house', owner: 2,
  x: 14, y: 16, tint: 0xffffff, size: 1, footprintWidth: 2, footprintHeight: 2,
  visualVariant: 'default', selected: false, currentHp: 500, maxHp: 550, isMemory: false,
};
const tower: ProjectedEntityView = { ...house, entityType: 'watch-tower', x: 10, y: 5, footprintWidth: 1, footprintHeight: 1 };

function inLine(id: number, x: number, y: number, wall: ProjectedEntityView = tower): ProjectedEntityView {
  const targetX = wall.x + (wall.footprintWidth - 1) / 2;
  const targetY = wall.y + (wall.footprintHeight - 1) / 2;
  const dx = targetX - x, dy = targetY - y, length = Math.hypot(dx, dy);
  return Object.freeze({
    ...house, id, entityType: wall === tower ? 'battering-ram' : 'siege-ram', x, y, owner: 1,
    kind: 'unit', layer: 'unit', footprintWidth: 1, footprintHeight: 1,
    contactFacing: [dx / length, dy / length] as const,
    attackAnimation: { tick: 1, sourceX: x, sourceY: y, targetX, targetY },
  });
}

const angles = [10.5, 10.75, 10].map((x, index) => inLine(20 + index, x, 6.75));
const collapse = {
  playerId: 1, tick: 3, seed: 'after', mapWidth: 60, mapHeight: 36, visibleCells: [], exploredCells: [],
  recentUnitDeaths: [], recentBuildingLosses: [{ tick: 3, building: tower }], projectiles: [],
};

// Fine-grid coordinates from the three ordinary orders in the single
// opening fixture. The second carriage used to vanish into the first.
it('keeps three logs on a single face and three carriages apart, including on reload', () => {
  const scene = createDisplayedPositionSmoother();
  const original = scene.apply([...angles, tower], 1, 0);
  const reloaded = createDisplayedPositionSmoother().apply([
    tower, ...angles.map(e => ({ ...e, attackAnimation: undefined })).reverse(),
  ], 12, 0);
  const roots = angles.map(e => original.find(v => v.id === e.id)!);
  for (const [i, root] of roots.entries()) {
    const { directionX, directionZ } = displayedRam(root)!;
    const toWall = (5.5 - root.y) / directionZ;
    expect(toWall).toBeCloseTo(.93, 4);
    expect(Math.abs(root.x + toWall * directionX - tower.x)).toBeLessThan(.41);
    const saved = reloaded.find(v => v.id === root.id)!;
    expect(saved.x).toBeCloseTo(root.x, 6);
    expect(saved.y).toBeCloseTo(root.y, 6);
    expect(unitTravelSample(root)).toBe(angles[i]);
    for (const peer of roots.slice(0, i)) expect(Math.hypot(root.x - peer.x, root.y - peer.y)).toBeGreaterThan(.95);
  }
});

it('keeps the eaves of four neighbouring armoured carriages separate along a Castle', () => {
  const castle: ProjectedEntityView = { ...house, entityType: 'castle', footprintWidth: 4, footprintHeight: 4 };
  const south = [14.75, 15, 16.25, 17.5].map((x, i) => inLine(20 + i, x, 20, castle));
  const roots = createDisplayedPositionSmoother().apply([...south, castle], 1, 0);
  let previous = -Infinity;
  for (const root of roots.slice(0, 4)) {
    const pose = displayedRam(root)!;
    expect(pose.directionZ).toBeCloseTo(-1, 4);
    expect(root.y - 19.5).toBeCloseTo(1.04, 4);
    expect(Math.abs(root.x - 15.5)).toBeLessThan(1.8);
    // Full width at the leading edge of the roof, including its bevel.
    expect(root.x - previous).toBeGreaterThan(1.456 * 1.445 / 2.08);
    previous = root.x;
  }
});

it('holds an earlier attacker still if someone else lands the final hit', () => {
  const scene = createDisplayedPositionSmoother();
  const witness = { ...angles[1], contactFacing: undefined };
  const first = scene.apply([witness, tower], 1, 0)[0]!;
  for (const tick of [3, 4, 5]) {
    const view = scene.apply([witness], tick, 0, collapse)[0]!;
    expect(view.x).toBeCloseTo(first.x, 6);
    expect(view.y).toBeCloseTo(first.y, 6);
    expect(displayedRam(view)).toBeDefined();
  }
  const newHit = { ...witness, attackAnimation: { ...witness.attackAnimation!, targetX: 11, tick: 6 } };
  expect(displayedRam(scene.apply([newHit], 6, 0)[0]!)).toBeUndefined();
});

it.each([
  ['battering-ram', 1, .93], ['capped-ram', 2, .985], ['siege-ram', 3, 1.04],
] as const)('keeps all four %s tyres dry without pulling the carriage into the tower', (entityType, tier, reach) => {
  const at = { ...inLine(22, 11.75, 5), entityType };
  const water: ProjectedEntityView = { ...house, id: 6, x: 12, y: 5, kind: 'tile', layer: 'terrain', entityType: 'water' };
  const frame = { ...collapse, recentBuildingLosses: [], visibleCells: [5 * 60 + 12] };
  const root = createDisplayedPositionSmoother().apply([at, tower, water], 1, 0, frame)[0]!;
  const seat = displayedRam(root)!;
  expect(seat.x).toBeCloseTo(10.5 + reach, 5);
  expect(root.y).toBe(5);
  // Preserve the full reach on an unseen bank. When the next tile is
  // known water, the last tyre must stop just short of the waterline.
  const dry = createDisplayedPositionSmoother().apply([at, tower, water], 1, 0, { ...frame, visibleCells: [] })[0]!;
  expect(dry.x).toBeCloseTo(seat.x, 5);
  const scale = (1.25 + tier * .065) / 2.08;
  for (const side of [-1, 1]) for (const axle of [-1, 1]) {
    const x = root.x + axle * .602 * scale;
    const y = root.y + side * .539 * scale;
    expect(Math.round(y)).toBe(5);
    expect(Math.round(x)).toBe(11);
    if (axle > 0) expect(x).toBeCloseTo(11.47, 4);
  }
});
