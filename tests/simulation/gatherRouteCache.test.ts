import { describe, expect, it } from 'vitest';

import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { createDropOffWalkFields } from '../../src/game/simulation/bridge/dropOffWalkField';
import type { StaticDefenceView } from '../../src/game/simulation/bridge/enemyDefenceRange';
import { createGatherDangerLookup } from '../../src/game/simulation/bridge/gatherRouteSafety';
import { createMovementPlanOps } from '../../src/game/simulation/bridge/movementPlanOps';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';

// A one-cell road on row 13. The opponent's town at y=15 reaches that
// road when its range changes from one to two. No terrain revision occurs.
function corridor(legacyReplay = false, divideAt?: number) {
  const game = createSimulationBridge('enemy-defence-gather-fixture');
  const { world } = game;
  const { units, resources } = game.getEconomyState();
  const worker = units.find(u => u.unitType === 'villager')!.id;
  const goal = resources[0]!.id;
  const origin = { x: 24, y: 13 };
  const destination = { x: 6, y: 13 };
  world.runMaintenance(() => world.setPosition(goal, destination));
  const threat: StaticDefenceView = {
    owner: 1, buildingType: 'town-center', isComplete: true,
    anchor: { x: 12, y: 15 }, attackRange: 1,
  };
  let threats = [threat];
  const accessor = new BridgeStateAccessor(() => world);
  const gatherDangerFor = createGatherDangerLookup(accessor, () => threats);
  let revision = 5;
  const deps = {
    mapWidth: world.grid.width, mapHeight: world.grid.height, gatherDangerFor,
    legacyReplay,
    structuralRevision: () => revision,
    isCellPassableForUnit: (_id: number, x: number, y: number) => y === 13 && x !== divideAt,
  };
  const plans = createMovementPlanOps({
    ...deps, world, movePathCache: new Map(), isCellPassableForWildlife: () => true,
  });
  const dropOffs = createDropOffWalkFields({
    ...deps,
    listDropOffBuildings: () => [{ id: goal, position: destination, footprint: { width: 1, height: 1 } }],
  });
  return {
    revise() { revision++; },
    approach: () => plans.findResourceApproachPlan(worker, goal),
    delivery: () => dropOffs.fieldFor(world, 2, 'food', worker)?.descendFrom(origin),
    fieldBuilds: () => dropOffs.stats.computed,
    changeRange(range: number) {
      threats = [{ ...threat, attackRange: range }];
    },
    clear() {
      threats = [];
    },
    order(explicit: boolean) {
      const g = world.getComponent<GathererComponent>(worker, 'gatherer')!;
      world.runMaintenance(() => world.setComponent(worker, 'gatherer', { ...g, hasExplicitGatherOrder: explicit }));
    },
    move(x: number) {
      world.runMaintenance(() => world.setPosition(worker, { x, y: 13 }));
    },
  };
}

describe('gathering route caches', () => {
  it.each([false, true])('retries a failed gather after a crossing according to replay mode (legacy %s)', legacy => {
    const route = corridor(legacy, 15);
    route.clear();
    expect(route.approach()).toBeNull();
    // Transport unload changes the start cell without changing the terrain.
    route.move(11);
    const step = { x: 10, y: 13 };
    if (legacy) expect(route.approach()).toBeNull();
    else expect(route.approach()?.nextStep).toEqual(step);
    route.revise();
    expect(route.approach()?.nextStep).toEqual(step);
  });

  it('updates both legs on a range change and a removal without changing the ground', () => {
    const route = corridor();
    expect(route.approach()?.nextStep).toEqual({ x: 23, y: 13 });
    expect(route.delivery()?.nextStep).toEqual({ x: 23, y: 13 });
    route.changeRange(1);
    expect(route.delivery()).toBeTruthy();
    expect(route.fieldBuilds()).toBe(1);
    route.changeRange(2);
    expect(route.approach()).toBeNull();
    expect(route.delivery()).toBeNull();
    expect(route.fieldBuilds()).toBe(2);
    route.clear();
    expect(route.approach()?.nextStep).toEqual({ x: 23, y: 13 });
    expect(route.delivery()?.nextStep).toEqual({ x: 23, y: 13 });
  });

  it('does not share a blocked route with explicit orders or a new start cell', () => {
    const route = corridor();
    route.changeRange(2);
    expect(route.delivery()).toBeNull();
    expect(route.approach()).toBeNull();
    route.order(true);
    expect(route.approach()).toBeTruthy();
    expect(route.delivery()).toBeTruthy();
    route.order(false);
    expect(route.delivery()).toBeNull();
    expect(route.approach()).toBeNull();
    expect(route.fieldBuilds()).toBe(2);
    route.move(11);
    expect(route.approach()?.nextStep).toEqual({ x: 10, y: 13 });
  });
});
