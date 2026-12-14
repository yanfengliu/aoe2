// A save has the mover's cell, target and fine transform, but no route cache.
// In an Islands match the two shortest turns after a load led a transport
// through different cells. Even the next traffic decision can then differ.
// Bound: one bridge-level land order, plus artificial passability grids
// including a corridor beyond the default A* search limit. Other
// commands' approach planners have separate tests.

import { World, type Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createMovementPlanOps } from '../../src/game/simulation/bridge/movementPlanOps';
import type {
  GameCommands, GameComponents, GameEvents, GameWorld,
} from '../../src/game/simulation/bridge/pureHelpers';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { UnitComponent } from '../../src/game/simulation/types';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

function grid(width: number, height: number, start: Position, withRevision = true) {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    gridWidth: width, gridHeight: height, seed: 'walk-continuation', tps: 10,
  });
  world.registerComponent('position');
  world.registerComponent('unit');
  const id = world.createEntity();
  world.addComponent(id, 'unit', { owner: 1, unitType: 'villager' });
  world.setPosition(id, start);

  const cells = { revision: 0, reads: 0, walls: new Set<number>(), gate: -1, water: new Set<number>() };
  const passable = (unitId: number, x: number, y: number, active: GameWorld): boolean => {
    cells.reads += 1;
    const index = y * width + x;
    if (cells.walls.has(index)) return false;
    const unit = active.getComponent<UnitComponent>(unitId, 'unit');
    if (cells.water.has(index) !== (unit?.unitType === 'transport-ship')) return false;
    return index !== cells.gate || unit?.owner === 1;
  };
  function planner() {
    return createMovementPlanOps({
      world, mapWidth: width, mapHeight: height, movePathCache: new Map(),
      isCellPassableForUnit: passable, isCellPassableForWildlife: passable,
      structuralRevision: withRevision ? () => cells.revision : undefined,
    }).resolveMovePlanFromCache;
  }
  const cached = planner();
  return {
    world, cells, id,
    move: (at: Position) => { world.runMaintenance(() => world.setPosition(id, at)); },
    warm: (target: Position) => cached(id, target),
    cold: (target: Position) => planner()(id, target),
  };
}

describe('a walk continued with and without its transient route', () => {
  it('loads after crossing one cell and agrees through arrival, including the intended traffic leg', () => {
    const options = { disableAiForOwners: new Set([2]), renderProjection: 'on-read' as const };
    const live = createSimulationBridge('walled-pocket-fixture', options);
    const scout = live.getEconomyState().units.find((u) => u.x === 2 && u.y === 2);
    if (!scout) throw new Error('missing scout in the pocket');
    const id = scout.id;
    expect(live.selectEntityById(id)).toBe(true);
    expect(live.issueMoveCommand(3, 4)).toBe(true);
    expect(stepBridgeUntil(live, () => {
      const p = live.world.getComponent<Position>(id, 'position');
      return !!p && Math.abs(p.x - 2) + Math.abs(p.y - 2) === 1;
    }, { maxSteps: 30 })).toBe(true);
    const loaded = createSimulationBridge('walled-pocket-fixture', {
      ...options, savedGame: structuredClone(live.saveGame()),
    });
    for (let step = 0; step < 60; step += 1) {
      expect(live.step(100).ticks).toBe(1);
      expect(loaded.step(100).ticks).toBe(1);
      expect(loaded.world.getComponent(id, 'unitTransform')).toEqual(live.world.getComponent(id, 'unitTransform'));
      expect(loaded.world.getComponent(id, 'position')).toEqual(live.world.getComponent(id, 'position'));
      expect(loaded.world.getState('aoe2.unitCommands')).toEqual(live.world.getState('aoe2.unitCommands'));
    }
    expect(live.getEconomyState().units.find((u) => u.id === id)).toMatchObject({ x: 3, y: 4, task: 'idle' });
  });

  it.each([false, true])('takes the same shortest walk at every cell, blocked target %s', (blocked) => {
    const walk = grid(2, 4, { x: 0, y: 0 });
    if (blocked) walk.cells.walls.add(7);
    const target = { x: 1, y: blocked ? 3 : 2 };
    const destination = { x: 1, y: 2 };
    const length = destination.x + destination.y;
    for (let step = 0; step <= length; step += 1) {
      const plan = walk.warm(target);
      expect(plan).toEqual(walk.cold(target));
      if (!plan) throw new Error('no walk');
      expect(plan.destination).toEqual(destination);
      expect(plan.nextStep.x + plan.nextStep.y).toBe(Math.min(step + 1, length));
      walk.move(plan.nextStep);
    }
  });

  it('breaks a tie between detours above and below a wall the same way after the first step', () => {
    // ...#    Both (2,0) and (2,2) are one row from the destination.
    // D#.U    Their heap order used to depend on the first step.
    // ....
    const walk = grid(4, 3, { x: 3, y: 1 });
    walk.cells.walls.add(3);
    walk.cells.walls.add(5);
    const target = { x: 0, y: 1 };
    expect(walk.warm(target)?.nextStep).toEqual({ x: 2, y: 1 });
    walk.move({ x: 2, y: 1 });
    const plan = walk.warm(target);
    expect(plan).toEqual(walk.cold(target));
    expect(plan?.destination).toEqual(target);
    expect([{ x: 2, y: 0 }, { x: 2, y: 2 }]).toContainEqual(plan?.nextStep);
  });

  it('distinguishes two blocked clicks even when a waypoint mutates the existing target', () => {
    const walk = grid(7, 1, { x: 3, y: 0 });
    walk.cells.walls.add(0);
    walk.cells.walls.add(6);
    const target = { x: 0, y: 0 };
    expect(walk.warm(target)?.destination).toEqual({ x: 1, y: 0 });
    target.x = 6;
    expect(walk.warm(target)).toEqual({ destination: { x: 5, y: 0 }, nextStep: { x: 4, y: 0 } });
  });

  it.each([true, false])('updates a far obstruction even with an open next step, revision source %s', (revision) => {
    const walk = grid(7, 1, { x: 0, y: 0 }, revision);
    const target = { x: 6, y: 0 };
    expect(walk.warm(target)?.destination).toEqual(target);
    walk.cells.walls.add(4);
    walk.cells.revision += 1;
    expect(walk.warm(target)?.destination).toEqual({ x: 3, y: 0 });
    walk.cells.walls.delete(4);
    walk.cells.revision += 1;
    expect(walk.warm(target)?.destination).toEqual(target);
  });

  it('never lends a previous owner\'s walk through a gate to the next unit with that id', () => {
    const walk = grid(7, 1, { x: 0, y: 0 });
    const target = { x: 6, y: 0 };
    walk.cells.gate = 4;
    expect(walk.warm(target)?.destination).toEqual(target);
    // Even without a topology change, the gate reads the asking unit's side.
    walk.world.runMaintenance(() => {
      walk.world.setComponent(walk.id, 'unit', { owner: 2, unitType: 'villager' });
    });
    expect(walk.warm(target)?.destination).toEqual({ x: 3, y: 0 });
  });

  it('checks the movement domain and current cell even with the same id and target', () => {
    const walk = grid(5, 2, { x: 0, y: 0 });
    const target = { x: 4, y: 0 };
    for (const water of [2, 3, 4, 7, 8, 9]) walk.cells.water.add(water);
    expect(walk.warm(target)?.destination).toEqual({ x: 1, y: 0 });
    walk.move({ x: 1, y: 0 });
    expect(walk.warm(target)?.nextStep).toEqual({ x: 1, y: 0 });
    // A new ship may leave its now-blocked start and sail to the order.
    walk.world.runMaintenance(() => {
      walk.world.setComponent(walk.id, 'unit', { owner: 1, unitType: 'transport-ship' });
    });
    expect(walk.warm(target)).toEqual({ destination: target, nextStep: { x: 2, y: 0 } });
    walk.move({ x: 4, y: 1 });
    expect(walk.warm(target)).toEqual({ destination: target, nextStep: target });
  });

  it('keeps the same turn when only the shorter search fits under the default A* limit', () => {
    // The full corridor takes over 10,000 expansions. After three forced
    // steps the walk fits, and there is a choice of where to change lanes.
    const walk = grid(2, 10_001, { x: 0, y: 0 });
    for (const wall of [1, 3, 5]) walk.cells.walls.add(wall);
    const target = { x: 1, y: 10_000 };
    for (let y = 1; y <= 3; y += 1) {
      expect(walk.warm(target)?.nextStep).toEqual({ x: 0, y });
      walk.move({ x: 0, y });
    }
    const plan = walk.warm(target);
    expect(plan?.destination).toEqual(target);
    expect(plan).toEqual(walk.cold(target));
  });

  it('keeps a long walk cheap even toward passable ground beyond a wall', () => {
    const walk = grid(60, 36, { x: 0, y: 0 });
    for (let y = 0; y < 36; y += 1) walk.cells.walls.add(y * 60 + 58);
    const target = { x: 59, y: 35 };
    const destination = { x: 57, y: 35 };
    const first = walk.warm(target);
    if (!first) throw new Error('no walk to the wall');
    expect(first.destination).toEqual(destination);
    const initialReads = walk.cells.reads;
    expect(initialReads).toBeGreaterThan(90);
    walk.move(first.nextStep);
    const length = destination.x + destination.y;
    for (let step = 1; step <= length; step += 1) {
      const plan = walk.warm(target);
      if (!plan) throw new Error('dropped the walk');
      expect(plan.destination).toEqual(destination);
      expect(plan.nextStep.x + plan.nextStep.y).toBe(Math.min(step + 1, length));
      walk.move(plan.nextStep);
    }
    expect(walk.world.getComponent(walk.id, 'position')).toEqual(destination);
    // Room for next-cell and target checks. Re-flooding even once exceeds it.
    expect(walk.cells.reads - initialReads).toBeLessThanOrEqual(length * 2);
  });
});
