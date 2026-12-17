import { expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { swingRam } from '../../src/rendering/foundry/ramStroke';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { unitTravelSample } from '../../src/rendering/displayedUnitSpacing';
import { footStride } from '../../src/rendering/foundry/stride';
import { resolveUnitAnimationState, type AoeUnitMotionHistory } from '../../src/rendering/voxel/aoeVoxelUnitAnimation';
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

it('rolls to the first blow without skipping a stretch of ground or spinning after coming to rest', () => {
  const scene = createDisplayedPositionSmoother();
  const ram = inLine(22, 10.5, 6.75);
  const hit = { ...ram, attackAnimation: { ...ram.attackAnimation!, tick: 11 } };
  const arriving = createDisplayedPositionSmoother().apply([hit, tower], 11, 0)[0]!;
  const travel = footStride(ram, 0);
  let history: AoeUnitMotionHistory | undefined;
  let previous: ProjectedEntityView | undefined;
  // Read the log relative to the carriage so a smooth ride can't
  // conceal a jump of the suspended beam on the first attack frame.
  const carriage = new Matrix4().makeScale(1.315 / 2.08, 1, 1.315 / 2.08);
  const log: number[] = [];
  let farthest = 0, rolls = 0;
  for (let sample = 6; sample <= 108; sample++) {
    const tick = Math.floor(sample / 6), alpha = sample / 6 - tick;
    const view = tick >= 11 ? hit : { ...ram, attackAnimation: undefined, contactFacing: undefined, y: tick < 6 ? 7.25 : 7 };
    const read = () => scene.apply([view, tower], tick, alpha)[0]!;
    const shown = read();
    expect(read()).toEqual(shown);
    const when = (tick + alpha) * 100;
    const resolved = resolveUnitAnimationState(shown, 'roller', history, when);
    const { attackPhase, attackWeight } = resolved.state;
    swingRam(new Matrix4(), carriage, shown, attackPhase, attackWeight, (part, transform) => {
      if (part === 'ramLog') log.push(transform.elements[14]);
    });
    if (previous && history && tick >= 11) {
      const step = Math.hypot(shown.x - previous.x, shown.y - previous.y);
      farthest = Math.max(farthest, step);
      const angle = resolved.state.gaitPhaseRadians - history.gaitPhaseRadians;
      const turn = Math.PI * 2;
      expect((angle + turn) % turn * travel / turn).toBeCloseTo(step, 5);
      if (step > 0) rolls++;
      if (tick >= 15) {
        expect(shown.x).toBeCloseTo(arriving.x, 6);
        expect(shown.y).toBeCloseTo(arriving.y, 6);
        expect(resolved.state.locomotionWeight).toBe(0);
        expect(step).toBe(0);
      }
    }
    history = resolved.history;
    previous = shown;
  }
  const rest = log[0];
  expect(log[60]).toBeCloseTo(rest, 6);
  expect(Math.min(...log.slice(60, 70))).toBeLessThan(rest - .04);
  expect(Math.max(...log)).toBeGreaterThan(rest + .2);
  expect(log[log.length - 1]).toBeCloseTo(rest, 6);
  expect(Math.max(...log.slice(1).map((z, i) => Math.abs(z - log[i])))).toBeLessThan(.06);
  expect(farthest).toBeLessThan(.08);
  expect(rolls).toBeGreaterThan(7);
});

it('leaves the flanks in place as the central ram rolls through a broken wall', () => {
  const scene = createDisplayedPositionSmoother();
  const line = scene.apply([...angles, tower], 1, 0);
  for (let tick = 2; tick <= 15; tick++) {
    const clear = angles.map((e, i) => ({
      ...e, attackAnimation: undefined, contactFacing: undefined,
      y: i === 0 && tick > 3 ? 6.5 : e.y,
    }));
    const released = scene.apply(clear, tick, 0, collapse);
    for (const i of [1, 2]) {
      expect(released[i].x).toBeCloseTo(line[i].x, 5);
      expect(released[i].y).toBeCloseTo(line[i].y, 5);
    }
  }
});
