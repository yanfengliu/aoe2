import { World } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { electTrafficWinnerDetailed } from '../../src/game/simulation/bridge/movementTrafficElection';
import { createMovementTrafficOps } from '../../src/game/simulation/bridge/movementTrafficOps';
import type { GameCommands, GameComponents, GameEvents, GameWorld } from '../../src/game/simulation/bridge/pureHelpers';
import { runToResourceStep } from '../../src/game/simulation/bridge/systems/toResourceStep';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import {
  createTrafficContestFixture, TRAFFIC_CONTEST_FIRST_TREE, TRAFFIC_CONTEST_WALL_X,
} from '../../src/game/simulation/fixtures/trafficContest';

// One woodcutter spent 2,401 ticks in (4,8). Each new tree lay through
// the opposite end of the lane and the skipped attempt lost its turn.
function review(ticks: number, legacyTraffic = false, gap = 1) {
  const at = { x: 4, y: 8 };
  const world = {
    tick: ticks,
    getComponent: (_: number, key: string) => {
      if (key === 'position') return at;
      if (key === 'unitTransform') return {
        trafficProgressCellX: 4, trafficProgressCellY: 8, trafficProgressTick: 0,
        trafficDirectionX: 0, trafficDirectionY: -1, trafficIntentKey: 'gather:resource:10',
        trafficAttemptTick: ticks - gap,
      };
      return { resourceType: 'tree', amount: 50 };
    },
  } as unknown as GameWorld;
  const moves: number[] = [];
  runToResourceStep({
    activeWorld: world, legacyTraffic, id: 1, unit: { unitType: 'villager', owner: 1 },
    gatherer: {
      task: 'to-resource', targetResourceId: 10, desiredResource: 'wood', hasExplicitGatherOrder: false,
      gatherProgressTicks: ticks - 1, carriedAmount: 0, carryCapacity: 10, carriedResource: null, dropOffBuildingId: null,
    },
    gatherTargetCounts: new Map([[10, 7]]),
    enemyStaticDefences: () => [], playerCarryOn: null, endExplicitOrderIfChained: () => {}, popQueuedEntityOrder: () => false,
    isUnitAtTarget: () => false, isHarvestableResource: () => true,
    findResourceApproachPlan: (_, target) => ({
      nextStep: { x: 4, y: target === 10 ? 7 : 9 }, destination: { x: 4, y: target === 10 ? 2 : 16 },
    }),
    assignResource: (_, __, gatherer) => {
      gatherer.targetResourceId = 11;
      return 'assigned';
    },
    moveUnitOneSubgridStep: (_, next) => { moves.push(next.y); },
  });
  return moves;
}

describe('a waiting villager sent to a different woodline', () => {
  it.each([400, 600])('requests the new step once at the %i tick review', ticks => {
    expect(review(ticks)).toEqual([9]);
  });

  it('leaves a break in the queue and historical routes alone', () => {
    expect(review(600, false, 3)).toEqual([]);
    expect(review(600, true)).toEqual([]);
  });
});

// A loaded carrier with the higher ID has been waiting longer. Freeze
// positions to isolate the one turn at the head of each queue.
function turns({ reverse = false, legacyTraffic = false, singleGap = false } = {}) {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    seed: 'return-trip', tps: 10, gridWidth: 8, gridHeight: 8,
  });
  world.registerComponent('unit');
  world.registerComponent('unitTransform');
  world.registerComponent('position');
  world.registerComponent('gatherer');
  const accessor = new BridgeStateAccessor(() => world);
  const tree = world.createEntity();
  const depot = world.createEntity();
  world.setPosition(tree, { x: 3, y: 6 });
  world.setPosition(depot, { x: 3, y: 1 });
  function worker(y: number, loaded: boolean) {
    const id = world.createEntity();
    world.setPosition(id, { x: 3, y });
    world.addComponent(id, 'unit', { owner: 1, unitType: 'villager' });
    world.addComponent(id, 'unitTransform', { fineX: 14, fineY: y * 4 + 2 });
    world.addComponent(id, 'gatherer', {
      task: loaded ? 'to-dropoff' : 'to-resource', targetResourceId: tree, dropOffBuildingId: depot,
      desiredResource: 'wood', hasExplicitGatherOrder: true, carriedResource: loaded ? 'wood' : null,
      carriedAmount: loaded ? 10 : 0, carryCapacity: 10, gatherProgressTicks: 0,
    });
    return { id, step: { x: 3, y: loaded ? 3 : 4 }, start: loaded ? 0 : 10 };
  }
  const outbound = worker(3, false), returning = worker(4, true);
  const order = reverse ? [returning, outbound] : [outbound, returning];
  const { resolveMovementTraffic } = createMovementTrafficOps({
    world, accessor, legacyTraffic,
    isCellPassableForUnit: (_, x, y) => x === 3 || (y !== 3 && (singleGap || y !== 4)),
  });
  const admissions: number[][] = [];
  for (let t = 0; t <= 51; t++) {
    const admitted = world.runMaintenance(() => order.filter(w => t >= w.start
      && resolveMovementTraffic(w.id, w.step).kind === 'proceed').map(w => w.id));
    if (t >= 49) admissions.push(admitted);
    world.step();
  }
  return { admissions, outbound: outbound.id, returning: returning.id };
}

describe('the two-way haul queue', () => {
  it.each([false, true])('admits the longest-waiting hauler after four tile walks, reversed order %s', reverse => {
    const { admissions, outbound, returning } = turns({ reverse });
    expect(admissions).toEqual([[outbound], [returning], [returning]]);
  });

  it.each([{ legacyTraffic: true }, { singleGap: true }])('keeps the original priority for %o', options => {
    const { admissions, outbound } = turns(options);
    expect(admissions).toEqual([[outbound], [outbound], [outbound]]);
  });

  it('gives a starved mover priority over a hauler who recently joined the queue', () => {
    const result = electTrafficWinnerDetailed([2, 1], 751, id => id === 2 ? 0 : 600, new Set([1]));
    expect(result).toEqual({ winner: 2, waited: 751, starved: true });
  });
});

it('brings all the woodcutters home through a long two-way passage without jumping or doubling up', () => {
  const seed = 'traffic-contest-fixture';
  const length = 5;
  const scenario = createTrafficContestFixture(seed, { wallThickness: length });
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario, disableAiForOwners: new Set([2]) }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const start = TRAFFIC_CONTEST_WALL_X;
  const crew = game.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager' && u.x < start);
  expect(crew).toHaveLength(24);
  expect(game.selectUnitsByIds(crew.map(u => u.id))).toBe(true);
  expect(game.issueContextCommand(TRAFFIC_CONTEST_FIRST_TREE.x, TRAFFIC_CONTEST_FIRST_TREE.y)).toBe(true);
  const previous = new Map(crew.map(u => [u.id, { x: u.x, ...game.world.getComponent(u.id, 'unitTransform')! }]));
  const carrying = new Map<number, number>();
  const delivered = new Set<number>();
  const trips = (b: typeof game) => crew.map(({ id }) => [
    b.world.getComponent(id, 'unitTransform'), b.world.getComponent(id, 'gatherer'),
  ]);
  let resumed: typeof game | undefined;
  let compared = 0;
  let longest = 0, jump = 0, entries = 0;
  for (let t = 1; t <= 3000; t++) {
    game.step(100);
    if (resumed && compared < 120) {
      resumed.step(100);
      compared++;
      if (compared % 20 === 0) {
        expect(trips(resumed)).toEqual(trips(game));
        expect(resumed.getHudState().playerResources.wood).toBe(game.getHudState().playerResources.wood);
      }
    }
    const incoming = new Map<number, number>();
    const crossed = new Set<number>();
    for (const { id } of crew) {
      const g = game.world.getComponent(id, 'gatherer')!;
      const next = game.world.getComponent(id, 'unitTransform')!;
      const { x } = game.world.getComponent(id, 'position')!;
      const last = previous.get(id)!;
      if ((x >= start && x < start + length) || (last.x >= start && last.x < start + length)) {
        if (last.x !== x) {
          const edge = Math.min(x, last.x);
          expect(crossed.has(edge), `second crossing of edge ${edge} at tick ${t}`).toBe(false);
          crossed.add(edge);
        }
        if (!resumed && next.trafficAttemptTick === t - 1 && (next.trafficProgressTick ?? t) <= t - 51) {
          resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
        }
        if (last.x !== x && x >= start && x < start + length) incoming.set(x, (incoming.get(x) ?? 0) + 1);
        jump = Math.max(jump, Math.abs(next.fineX - last.fineX) + Math.abs(next.fineY - last.fineY));
      }
      previous.set(id, { x, ...next });
      if (g.task === 'to-dropoff' && g.carriedAmount > 0 && !carrying.has(id)) carrying.set(id, t);
      const depart = carrying.get(id);
      if (depart === undefined) continue;
      longest = Math.max(longest, t - depart);
      if (x < start && g.carriedAmount === 0) {
        delivered.add(id);
        carrying.delete(id);
      }
    }
    entries = Math.max(entries, ...incoming.values());
  }
  expect({ jump, entries }).toEqual({ jump: 1, entries: 1 });
  expect(compared).toBe(120);
  expect(delivered.size).toBe(24);
  expect(longest).toBeLessThan(1200);
}, 60_000);
