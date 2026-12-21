import { World, type Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { gathererDropOffStuckSinceTickCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createMovementTrafficOps } from '../../src/game/simulation/bridge/movementTrafficOps';
import type {
  GameCommands,
  GameComponents,
  GameEvents,
  GameWorld,
} from '../../src/game/simulation/bridge/pureHelpers';
import { runDropOffStep } from '../../src/game/simulation/bridge/systems/dropOffStep';
import type { GathererComponent, UnitComponent, UnitTransformComponent } from '../../src/game/simulation/types';

type TrafficProvenanceTransform = UnitTransformComponent & {
  trafficIntentKey?: string;
  trafficAttemptTick?: number;
};

function createTrafficWorld(): GameWorld {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    gridWidth: 8,
    gridHeight: 8,
    seed: 'movement-traffic-edge-cases',
    tps: 10,
  });
  world.registerComponent('position');
  world.registerComponent('unit');
  world.registerComponent('unitTransform');
  world.registerComponent('gatherer');
  return world;
}

function addUnit(world: GameWorld, position: Position, owner = 1): number {
  const id = world.createEntity();
  world.setPosition(id, position);
  world.addComponent(id, 'unit', { owner, unitType: 'villager' });
  world.addComponent(id, 'unitTransform', {
    fineX: position.x * 4,
    fineY: position.y * 4,
  });
  return id;
}

function setRememberedTraffic(
  world: GameWorld,
  id: number,
  direction: Position,
  provenance: { intentKey: string; attemptTick: number },
): void {
  const transform = world.getComponent<UnitTransformComponent>(id, 'unitTransform');
  if (!transform) throw new Error(`Missing unit transform for ${id}`);
  world.setComponent(id, 'unitTransform', {
    ...transform,
    trafficDirectionX: direction.x,
    trafficDirectionY: direction.y,
    trafficIntentKey: provenance.intentKey,
    trafficAttemptTick: provenance.attemptTick,
  } as TrafficProvenanceTransform);
}

function resolver(
  world: GameWorld,
  accessor: BridgeStateAccessor,
  passableCells: ReadonlySet<string> = new Set(),
  legacyReplay = false,
): ReturnType<typeof createMovementTrafficOps>['resolveMovementTraffic'] {
  return createMovementTrafficOps({
    world,
    accessor,
    legacyReplay,
    isCellPassableForUnit: (_id, x, y) => passableCells.has(`${x},${y}`),
  }).resolveMovementTraffic;
}

describe('the first delivery step to a new depot', () => {
  function crossing(prior: 'stale' | 'none' | 'existing', age: number | undefined, complete: boolean, legacyReplay = false) {
    const world = createTrafficWorld();
    const east = { x: 3, y: 2 };
    const west = { x: 2, y: 2 };
    const miner = addUnit(world, east);
    const walker = addUnit(world, west);
    world.setComponent(miner, 'unitTransform', { fineX: 12, fineY: 10, moveCarryHundredths: 96 });
    world.setComponent(walker, 'unitTransform', { fineX: 11, fineY: 10, moveCarryHundredths: 96 });
    const store = world.createEntity();
    world.setPosition(store, { x: 0, y: 2 });
    const previous = world.createEntity();
    world.destroyEntity(previous);
    world.addComponent(miner, 'gatherer', {
      desiredResource: 'gold', hasExplicitGatherOrder: true, task: 'to-dropoff',
      targetResourceId: null, dropOffBuildingId: prior === 'none' ? null : prior === 'existing' ? store : previous, carriedResource: 'gold',
      carriedAmount: 10, carryCapacity: 10, gatherProgressTicks: 0,
    });
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, commands => { commands.set(walker, { type: 'move', target: { x: 6, y: 2 } }); });
    if (age !== undefined) {
      accessor.mutate(gathererDropOffStuckSinceTickCodec, stuck => { stuck.set(miner, world.tick); });
      for (let tick = 0; tick < age; tick++) world.step();
    }
    const resolve = resolver(world, accessor, new Set(['1,2', '2,2', '3,2', '4,2', '5,2', '6,2']), legacyReplay);
    const stuckMap = accessor.get(gathererDropOffStuckSinceTickCodec);
    const gatherer = world.getComponent<GathererComponent>(miner, 'gatherer')!;
    const unit = world.getComponent<UnitComponent>(miner, 'unit')!;
    const dropOffDeps = { findNearestDropOffBuilding: () => null, findBuildingApproachPlan: () => null };
    // A player command asks to cross before the economy takes its
    // first step. Let the actual delivery system choose the depot
    // and clear its retry clock before requesting the reverse step.
    return world.runMaintenance(() => {
      const decisions = [resolve(walker, east).kind];
      runDropOffStep({
        world, accessor, id: miner, unit, gatherer, position: east, aiStates: new Map(), stuckMap, legacyReplay,
        clearStuck: id => { stuckMap.delete(id); }, setStuck: (id, t) => { stuckMap.set(id, t); },
        dropOffDeps, ...dropOffDeps,
        findDropOffWalkField: () => complete ? {
          haulDistance: () => 2, nearestDropOffId: () => store,
          descendFrom: () => ({ destination: { x: 1, y: 2 }, dropOffId: store, nextStep: west }),
        } : null,
        isUnitAtTarget: () => false,
        moveUnitOneSubgridStep: (id, step) => {
          expect(gatherer.dropOffBuildingId).toBe(store);
          expect(stuckMap.has(id)).toBe(false);
          decisions.push(resolve(id, step).kind);
        },
        ensurePlayerScoreCounters: () => ({ resourcesGathered: 0 }),
      });
      return { decisions, stuckSince: stuckMap.get(miner) };
    });
  }

  it.each(['existing', 'stale', 'none'] as const)('admits only the miner when a depot opens on a retry (previous ID %s)', prior => {
    expect(crossing(prior, 30, true)).toEqual({ decisions: ['wait', 'proceed'], stuckSince: undefined });
  });

  it.each(['existing', 'stale', 'none'] as const)('leaves the lane open between retries (previous ID %s)', prior => {
    expect(crossing(prior, 29, true)).toEqual({ decisions: ['proceed'], stuckSince: 0 });
  });

  it('leaves the lane open when no retry has been scheduled and no depot exists', () => {
    expect(crossing('none', undefined, false)).toEqual({ decisions: ['proceed'], stuckSince: 0 });
  });

  it('keeps the first crossing exclusive if the miner gets a destination after the walker moves', () => {
    expect(crossing('none', undefined, true)).toEqual({ decisions: ['proceed', 'wait'], stuckSince: undefined });
  });

  it('resets the retry clock if the new depot is still incomplete', () => {
    expect(crossing('none', 30, false)).toEqual({ decisions: ['wait'], stuckSince: 30 });
  });

  it('preserves historical lane admission in legacy replays', () => {
    expect(crossing('none', 30, false, true)).toEqual({ decisions: ['proceed'], stuckSince: 30 });
  });
});


describe('movement traffic arbitration edge cases', () => {
  it('ignores a stale opposite remembered leg after the front unit receives a new same-flow order', () => {
    const world = createTrafficWorld();
    const followerId = addUnit(world, { x: 1, y: 2 });
    const frontId = addUnit(world, { x: 2, y: 2 });
    setRememberedTraffic(world, frontId, { x: -1, y: 0 }, {
      intentKey: 'old-west-order',
      attemptTick: world.tick - 1,
    });
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, (commands) => {
      commands.set(followerId, { type: 'move', target: { x: 6, y: 2 } });
      commands.set(frontId, { type: 'move', target: { x: 6, y: 2 } });
    });
    const resolveTraffic = resolver(
      world,
      accessor,
      new Set(['1,2', '2,2', '3,2', '4,2', '5,2', '6,2']),
    );

    expect(resolveTraffic(followerId, { x: 2, y: 2 }).kind).toBe('wait');
  });

  it('waits when a cycle peer shares the next cell with an active acyclic occupant', () => {
    const world = createTrafficWorld();
    const moverId = addUnit(world, { x: 1, y: 2 });
    const cyclePeerId = addUnit(world, { x: 2, y: 2 });
    const stationaryPeerId = addUnit(world, { x: 2, y: 2 });
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, (commands) => {
      commands.set(moverId, { type: 'move', target: { x: 6, y: 2 } });
      commands.set(cyclePeerId, { type: 'move', target: { x: 1, y: 2 } });
      commands.set(stationaryPeerId, { type: 'move', target: { x: 2, y: 2 } });
    });

    expect(resolver(world, accessor)(moverId, { x: 2, y: 2 }).kind).toBe('wait');
  });

  it('does not let a real caller claim a cycle whose lower-id peer never attempted recently', () => {
    const world = createTrafficWorld();
    const unattemptedId = addUnit(world, { x: 2, y: 2 });
    const callerId = addUnit(world, { x: 1, y: 2 });
    setRememberedTraffic(world, unattemptedId, { x: -1, y: 0 }, {
      intentKey: 'matching-but-unattempted-order',
      attemptTick: world.tick - 2,
    });
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, (commands) => {
      commands.set(unattemptedId, { type: 'move', target: { x: 1, y: 2 } });
      commands.set(callerId, { type: 'move', target: { x: 2, y: 2 } });
    });

    // Conservative waiting is valid: the lower-id peer has an active command,
    // but did not make a current or previous-tick traffic attempt.
    expect(resolver(world, accessor)(callerId, { x: 2, y: 2 }).kind).toBe('wait');
  });

  it('sees a late attempt in an open cell after a different lane was checked', () => {
    const world = createTrafficWorld();
    const rear = addUnit(world, { x: 1, y: 2 });
    const front = addUnit(world, { x: 2, y: 2 });
    const outsider = addUnit(world, { x: 2, y: 2 }, 2);
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, commands => {
      commands.set(rear, { type: 'move', target: { x: 6, y: 2 } });
      commands.set(outsider, { type: 'move', target: { x: 5, y: 2 } });
    });
    // The rear unit is in a choke. The next two cells each have an open
    // flank. Standing idle and moving for another owner both leave room.
    const resolve = resolver(world, accessor, new Set(['2,1', '3,1', '2,2', '3,2']));
    const enter = () => resolve(rear, { x: 2, y: 2 }).kind;
    expect(enter()).toBe('proceed');
    expect(resolve(front, { x: 3, y: 2 })).toEqual({ kind: 'proceed' });
    expect(enter()).toBe('wait');
    world.step();
    // The previous attempt alone cannot block the lane on another tick.
    world.runMaintenance(() => expect(enter()).toBe('proceed'));
  });

  it('keeps the same occupants until the next tick even if one moves before arbitration', () => {
    const world = createTrafficWorld();
    const rear = addUnit(world, { x: 1, y: 2 });
    const front = addUnit(world, { x: 2, y: 2 });
    const third = addUnit(world, { x: 3, y: 2 });
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, commands => {
      for (const id of [rear, front, third]) commands.set(id, { type: 'move', target: { x: 6, y: 2 } });
    });
    const resolve = resolver(world, accessor);
    expect(resolve(third, { x: 4, y: 2 }).kind).toBe('proceed');
    world.setPosition(front, { x: 5, y: 2 });
    expect(resolve(rear, { x: 2, y: 2 }).kind).toBe('wait');
    world.step();
    world.runMaintenance(() => expect(resolve(rear, { x: 2, y: 2 }).kind).toBe('proceed'));
  });

  it('admits just one of two late starters trying to swap cells', () => {
    const world = createTrafficWorld();
    const a = addUnit(world, { x: 2, y: 2 });
    const b = addUnit(world, { x: 3, y: 2 });
    const accessor = new BridgeStateAccessor(() => world);
    const resolve = resolver(world, accessor);
    // Neither was moving in the snapshot. The first approval stands
    // even if the second request would win a new vote by unit id.
    expect(resolve(b, { x: 2, y: 2 }).kind).toBe('proceed');
    expect(resolve(a, { x: 3, y: 2 }).kind).toBe('wait');
  });

  it('includes every active branch of a jam and excludes only the parked units', () => {
    const world = createTrafficWorld();
    const a = addUnit(world, { x: 2, y: 2 });
    const b = addUnit(world, { x: 3, y: 2 });
    const bystander = addUnit(world, { x: 3, y: 2 });
    const accessor = new BridgeStateAccessor(() => world);
    // The westbound worker sees the eastern order and waits for its
    // first step. The late third request then changes the closed set.
    accessor.mutate(unitCommandsCodec, commands => { commands.set(a, { type: 'move', target: { x: 6, y: 2 } }); });
    const resolve = resolver(world, accessor);
    expect(resolve(b, { x: 2, y: 2 }).kind).toBe('wait');
    expect(resolve(a, { x: 3, y: 2 }).kind).toBe('proceed');
    resolve(bystander, { x: 4, y: 2 });
    expect(resolve(a, { x: 3, y: 2 }).kind).toBe('wait');
    resolve(bystander, { x: 2, y: 2 });
    expect(resolve(a, { x: 3, y: 2 }).kind).toBe('proceed');
  });

  it('keeps co-located origin reservations independent between owners', () => {
    const world = createTrafficWorld();
    const playerOneId = addUnit(world, { x: 1, y: 2 }, 1);
    const playerTwoId = addUnit(world, { x: 1, y: 2 }, 2);
    const accessor = new BridgeStateAccessor(() => world);
    accessor.mutate(unitCommandsCodec, (commands) => {
      commands.set(playerOneId, { type: 'move', target: { x: 6, y: 2 } });
      commands.set(playerTwoId, { type: 'move', target: { x: 6, y: 2 } });
    });
    const resolveTraffic = resolver(
      world,
      accessor,
      new Set(['1,2', '2,2', '3,2', '4,2', '5,2', '6,2']),
    );

    expect(resolveTraffic(playerOneId, { x: 2, y: 2 }).kind).toBe('proceed');
    expect(resolveTraffic(playerTwoId, { x: 2, y: 2 }).kind).toBe('proceed');
  });
});
