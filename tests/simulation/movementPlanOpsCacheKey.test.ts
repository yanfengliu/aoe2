// The approach-plan cache's KEY — built in movementPlanOps, not in the cache
// container — must pin every input the search reads, and the answer it replays
// must be the answer a fresh search would give under the real passability
// predicate.
//
// Review C5: the shipping tests pinned the container and left the key
// construction untested. Dropping `:${range}` from the building key survived
// every cache, villager and movement test in the repo — two ranges for one
// (unit, building) shared one entry, and monk action range, drop-off range and
// attack range are live collision sources. This is the test that kills it.
//
// Conversion also changes gate access in place. The bridge case is in
// convertedUnitGateReplan.test.ts. These checks cover churn without a revision.

import { World, type Position } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';

import { createMovementPlanOps } from '../../src/game/simulation/bridge/movementPlanOps';
import type {
  GameCommands,
  GameComponents,
  GameEvents,
  GameWorld,
} from '../../src/game/simulation/bridge/pureHelpers';
import type { UnitComponent } from '../../src/game/simulation/types';

// 6x3 map with one open row, y=1. Cell (2,1) is a gate owned by player 1.
//   x: 0 1 2 3 4 5     y=1:  . U G . R .     (house at (4,0)-(5,1))
const WIDTH = 6;
const HEIGHT = 3;
const GATE: Position = { x: 2, y: 1 };
const UNIT_CELL: Position = { x: 1, y: 1 };

function makeWorld(): GameWorld {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    gridWidth: WIDTH, gridHeight: HEIGHT, seed: 'movement-plan-ops-cache-key', tps: 10,
  });
  world.registerComponent('position');
  world.registerComponent('unit');
  world.registerComponent('resource');
  world.registerComponent('building');
  return world;
}

function opsFor(
  world: GameWorld,
  revision: (() => number) | undefined,
  blocked: ReadonlySet<string> = new Set(),
  onProbe?: () => void,
  legacyReplay = false,
): ReturnType<typeof createMovementPlanOps> {
  // Mirrors isCellPassableForUnit: the open row is passable except where a
  // test blocks a cell, and the gate admits only the ASKING unit's owner.
  const isCellPassableForUnit = (unitId: number, x: number, y: number, w: GameWorld): boolean => {
    onProbe?.();
    if (y !== 1 || x < 0 || x >= WIDTH) return false;
    if (w.getComponent<UnitComponent>(unitId, 'unit')?.unitType === 'transport-ship') return false;
    if (blocked.has(`${String(x)},${String(y)}`)) return false;
    if (x === GATE.x && y === GATE.y) {
      return w.getComponent<UnitComponent>(unitId, 'unit')?.owner === 1;
    }
    return true;
  };
  return createMovementPlanOps({
    world,
    mapWidth: WIDTH,
    mapHeight: HEIGHT,
    movePathCache: new Map(),
    isCellPassableForUnit,
    isCellPassableForWildlife: () => true,
    structuralRevision: revision,
    legacyReplay,
  });
}

function seed(world: GameWorld): { unit: number; resource: number; house: number } {
  const unit = world.createEntity();
  world.setPosition(unit, UNIT_CELL);
  world.addComponent(unit, 'unit', { owner: 1, unitType: 'villager' });
  const resource = world.createEntity();
  world.setPosition(resource, { x: 4, y: 1 });
  world.addComponent(resource, 'resource', { resourceType: 'wood', amount: 100 });
  const house = world.createEntity();
  world.setPosition(house, { x: 4, y: 0 });
  world.addComponent(house, 'building', { buildingType: 'house', owner: 2 });
  return { unit, resource, house };
}

describe('the approach-plan cache key', () => {
  it.each([false, true])('reconsiders a building after a ferry trip (legacy replay %s)', legacy => {
    const world = makeWorld();
    const { unit, house } = seed(world);
    // A water gap at the gate seals the house off from our departure cell.
    const blocked = new Set(['2,1']);
    const probe = vi.fn();
    let revision = 3;
    const find = opsFor(world, () => revision, blocked, probe, legacy).findBuildingApproachPlan;
    expect(find(unit, house)).toBeNull();
    expect(probe).toHaveBeenCalled();
    probe.mockClear();
    for (let i = 0; i < 20; i++) expect(find(unit, house)).toBeNull();
    expect(probe).not.toHaveBeenCalled();

    // The boat changes the start cell without changing the topology. A
    // reload here starts with a cold cache, which must agree with live play.
    world.runMaintenance(() => world.setPosition(unit, { x: 3, y: 1 }));
    const landed = opsFor(world, undefined, blocked).findBuildingApproachPlan(unit, house);
    expect(landed?.destination).toEqual({ x: 3, y: 1 });
    expect(find(unit, house)).toEqual(legacy ? null : landed);
    revision++;
    expect(find(unit, house)).toEqual(landed);
  });

  for (const kind of ['resource', 'building'] as const) {
    function reader(ops: ReturnType<typeof opsFor>) {
      return (id: number, target: number, world: GameWorld) => kind === 'resource'
        ? ops.findResourceApproachPlan(id, target, world)
        : ops.findBuildingApproachPlan(id, target, 1, world);
    }

    it(`protects the cached ${kind} route from a caller editing a returned plan`, () => {
      const world = makeWorld();
      const { unit, resource, house } = seed(world);
      const target = kind === 'resource' ? resource : house;
      const probe = vi.fn();
      const find = reader(opsFor(world, () => 6, undefined, probe));
      const fresh = reader(opsFor(world, undefined));
      const first = find(unit, target, world);
      expect(first).toEqual(fresh(unit, target, world));
      expect(first?.nextStep).toEqual(GATE);
      first!.nextStep.x = 5;
      first!.destination.x = 0;
      probe.mockClear();
      expect(find(unit, target, world)).toEqual(fresh(unit, target, world));
      expect(probe).not.toHaveBeenCalled();
    });

    it(`never mixes ${kind} routes between worlds, unit owners or generations`, () => {
      const world = makeWorld();
      const { unit, resource, house } = seed(world);
      const target = kind === 'resource' ? resource : house;
      const probe = vi.fn();
      const find = reader(opsFor(world, () => 6, undefined, probe));
      const fresh = reader(opsFor(world, undefined));
      expect(find(unit, target, world)?.nextStep).toEqual(GATE);
      probe.mockClear();
      const foreign = makeWorld();
      expect(seed(foreign).unit).toEqual(unit);
      foreign.runMaintenance(() => foreign.setComponent(unit, 'unit', { owner: 2, unitType: 'villager' }));
      expect(find(unit, target, foreign)).toBeNull();
      expect(probe).toHaveBeenCalled();

      // Changing owner, changing movement type, or reusing an id can all
      // invalidate an answer even at the same origin and revision.
      for (const [owner, unitType] of [[2, 'villager'], [1, 'villager'], [1, 'transport-ship']] as const) {
        world.runMaintenance(() => world.setComponent(unit, 'unit', { owner, unitType }));
        expect(find(unit, target, world)).toEqual(fresh(unit, target, world));
      }
      const before = world.getEntityGeneration(unit);
      const replacement = world.runMaintenance(() => {
        world.destroyEntity(unit);
        const next = world.createEntity();
        world.setPosition(next, UNIT_CELL);
        world.addComponent(next, 'unit', { owner: 1, unitType: 'villager' });
        return next;
      });
      expect(replacement).toBe(unit);
      expect(world.getEntityGeneration(unit)).not.toBe(before);
      probe.mockClear();
      expect(find(replacement, target, world)?.nextStep).toEqual(GATE);
      expect(probe).toHaveBeenCalled();
    });
  }

  it('replays exactly what a fresh search returns for the same state', () => {
    const world = makeWorld();
    const { unit, resource, house } = seed(world);
    const ops = opsFor(world, () => 7);
    const fresh = opsFor(world, () => 7);
    // Warm the cache, then compare its replay with a cold instance.
    ops.findResourceApproachPlan(unit, resource, world);
    ops.findBuildingApproachPlan(unit, house, 1, world);
    expect(ops.findResourceApproachPlan(unit, resource, world))
      .toEqual(fresh.findResourceApproachPlan(unit, resource, world));
    expect(ops.findBuildingApproachPlan(unit, house, 1, world))
      .toEqual(fresh.findBuildingApproachPlan(unit, house, 1, world));
  });

  it('follows a topology change once the revision moves', () => {
    const world = makeWorld();
    const { unit, resource } = seed(world);
    const blocked = new Set<string>();
    let revision = 7;
    const ops = opsFor(world, () => revision, blocked);
    expect(ops.findResourceApproachPlan(unit, resource, world)?.nextStep).toEqual(GATE);
    // A building lands on (3,1): the only route to the wood is closed.
    blocked.add('3,1');
    revision += 1;
    expect(ops.findResourceApproachPlan(unit, resource, world)).toBeNull();
  });

  it('keeps one (unit, building) entry per approach range', () => {
    // At range 1 the nearest approach cell to the house is (3,1); at range 2
    // the gate cell (2,1) qualifies and is found first. Same unit, same cell,
    // same revision — only the range differs, and the answers must too.
    const world = makeWorld();
    const { unit, house } = seed(world);
    const ops = opsFor(world, () => 7);
    const fresh = opsFor(world, () => 7);
    const atRangeOne = ops.findBuildingApproachPlan(unit, house, 1, world);
    const atRangeTwo = ops.findBuildingApproachPlan(unit, house, 2, world);
    expect(atRangeOne?.destination).toEqual({ x: 3, y: 1 });
    expect(atRangeTwo, 'the range-2 call replayed the range-1 entry')
      .toEqual(fresh.findBuildingApproachPlan(unit, house, 2, world));
    expect(atRangeTwo?.destination).toEqual(GATE);
  });

  it('stops replaying a route through a gate once the owner flip has bumped the revision', () => {
    // Match the revision bump done by flipConvertedUnit in the live bridge.
    const world = makeWorld();
    const { unit, resource } = seed(world);
    let revision = 7;
    const ops = opsFor(world, () => revision);
    expect(ops.findResourceApproachPlan(unit, resource, world)?.nextStep).toEqual(GATE);
    world.runMaintenance(() => {
      world.setComponent(unit, 'unit', { owner: 2, unitType: 'villager' });
    });
    revision += 1;
    expect(ops.findResourceApproachPlan(unit, resource, world), 'an enemy of the gate walked through it')
      .toBeNull();
  });
});

describe('the unit-range plan cache', () => {
  const target = { x: 5, y: 1 };

  it('reuses successes and failures until topology changes, without sharing a mutable answer', () => {
    const world = makeWorld();
    const { unit } = seed(world);
    const blocked = new Set<string>();
    let revision = 0;
    const probe = vi.fn();
    const find = opsFor(world, () => revision, blocked, probe).findUnitRangePlan;
    const fresh = opsFor(world, undefined, blocked).findUnitRangePlan;
    const expected = fresh(unit, target, 1);
    const plan = find(unit, target, 1);
    expect(plan).toEqual(expected);
    expect(plan?.nextStep).toEqual(GATE);
    expect(probe).toHaveBeenCalled();
    plan!.nextStep.y = 0;
    plan!.destination.x = 0;
    probe.mockClear();
    for (let repeat = 0; repeat < 12; repeat += 1) {
      const replay = find(unit, { ...target }, 1, world);
      expect(replay).toEqual(expected);
      replay!.nextStep.x = 5;
      replay!.destination.y = 0;
    }
    expect(probe).not.toHaveBeenCalled();

    blocked.add('3,1');
    revision += 1;
    expect(find(unit, target, 1)).toBeNull();
    expect(probe).toHaveBeenCalled();
    probe.mockClear();
    expect(find(unit, target, 1)).toEqual(fresh(unit, target, 1));
    expect(probe).not.toHaveBeenCalled();
    blocked.clear();
    revision += 1;
    expect(find(unit, target, 1)).toEqual(expected);
    expect(probe).toHaveBeenCalled();
  });

  it('matches a fresh search as either endpoint moves or range changes', () => {
    const world = makeWorld();
    const { unit } = seed(world);
    const find = opsFor(world, () => 1).findUnitRangePlan;
    const fresh = opsFor(world, undefined).findUnitRangePlan;
    const check = (cell: Position, range: number): void => {
      const expected = fresh(unit, cell, range);
      expect(find(unit, cell, range)).toEqual(expected);
      expect(find(unit, cell, range)).toEqual(expected);
    };
    check(target, 1);
    check(target, 2);
    check({ x: 4, y: 1 }, 1);
    check({ x: 5, y: 0 }, 1);
    world.runMaintenance(() => world.setPosition(unit, GATE));
    check(target, 1);
    world.runMaintenance(() => world.setPosition(unit, { x: 4, y: 1 }));
    check(target, 1);
    const atGoal = find(unit, target, 1);
    expect(atGoal?.nextStep).toBe(atGoal?.destination);
  });

  it('checks owner, movement type and recycled id even without a revision bump', () => {
    const world = makeWorld();
    const { unit } = seed(world);
    const probe = vi.fn();
    const find = opsFor(world, () => 1, undefined, probe).findUnitRangePlan;
    const fresh = opsFor(world, undefined).findUnitRangePlan;
    const initial = find(unit, target, 1);
    expect(initial?.nextStep).toEqual(GATE);
    world.runMaintenance(() => world.setComponent(unit, 'unit', { owner: 2, unitType: 'villager' }));
    expect(find(unit, target, 1)).toEqual(fresh(unit, target, 1));
    world.runMaintenance(() => world.setComponent(unit, 'unit', { owner: 1, unitType: 'transport-ship' }));
    expect(find(unit, target, 1)).toEqual(fresh(unit, target, 1));

    const generation = world.getEntityGeneration(unit);
    const replacement = world.runMaintenance(() => {
      world.destroyEntity(unit);
      const id = world.createEntity();
      world.setPosition(id, UNIT_CELL);
      world.addComponent(id, 'unit', { owner: 1, unitType: 'villager' });
      return id;
    });
    expect(replacement).toBe(unit);
    expect(world.getEntityGeneration(unit)).not.toBe(generation);
    probe.mockClear();
    expect(find(replacement, target, 1)).toEqual(initial);
    expect(probe).toHaveBeenCalled();
  });

  it('never reuses results across worlds or without a revision source', () => {
    const world = makeWorld();
    const { unit } = seed(world);
    const foreign = makeWorld();
    expect(seed(foreign).unit).toBe(unit);
    const probe = vi.fn();
    const find = opsFor(world, () => 1, undefined, probe).findUnitRangePlan;
    const uncached = opsFor(world, undefined, undefined, probe).findUnitRangePlan;
    const expected = find(unit, target, 1);
    for (let repeat = 0; repeat < 2; repeat += 1) {
      probe.mockClear();
      expect(find(unit, target, 1, foreign)).toEqual(expected);
      expect(probe).toHaveBeenCalled();
      probe.mockClear();
      expect(uncached(unit, target, 1)).toEqual(expected);
      expect(probe).toHaveBeenCalled();
    }
    probe.mockClear();
    expect(find(unit, target, 1)).toEqual(expected);
    expect(probe).not.toHaveBeenCalled();
  });
});
