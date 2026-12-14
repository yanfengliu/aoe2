// The AI's seal guard counts a foundation nobody has started as a wall (work
// 126; aiSitePlacement.ts; the map-connectivity gate's rule 2).
//
// Units walk over an unstarted foundation now (update 185872), so the
// movement's own passability, which the seal guard floods, calls its cells
// open ground. But it is a wall the moment it starts. Read as open, the guard
// would let the AI fill the last gap beside one of its own foundations, and
// the map would seal when that foundation went up. So the guard counts every
// unstarted foundation, whoever owns it, as a wall, as the independent judge
// of aiPlacementKeepsMapConnected.test.ts (`staticGridOf`, every building
// footprint a wall) always did.
//
// BOUND: the first describe is the AI site search over hand-drawn predicates
// on a 40x40 grid: a map-wide wall along y = 20 with a two-cell gap, an
// unstarted foundation in one cell of it, and the other cell the only anchor
// the search may take. The second checks final approaches in a tiny
// enclosure and a real Arena opening. The last checks the live wiring
// (trainingMarketOps.ts), read through the search's instrument seam: on one
// fixture, every search the AI makes while it owns an unstarted foundation
// must be handed a guard that calls that foundation's cells walls. It does not
// play out a seal; a real match staying connected is
// aiPlacementKeepsMapConnected.test.ts and scripts/mapConnectivity.mjs.

import { afterEach, describe, expect, it } from 'vitest';
import { walkToSite } from './builderWalkProbe';

import { createAiSitePlacement, placementSearchInstrument } from '../../src/game/simulation/bridge/aiSitePlacement';
import { createBridgeState } from '../../src/game/simulation/bridge/bridgeState';
import { findPlacementAnchorNear } from '../../src/game/simulation/bridge/placementSearch';
import { buildingFootprint } from '../../src/game/simulation/bridge/pureHelpers';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { UNBUILT_FOUNDATIONS_AI_GUARD_SEED } from '../../src/game/simulation/fixtures/unbuiltFoundations';

const SIZE = 40;
const FOUNDATION = { x: 20, y: 20 };
const GAP = { x: 21, y: 20 };

const wall = (x: number, y: number): boolean => y === 20 && x !== FOUNDATION.x && x !== GAP.x;
const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

function search(foundationIsWall: boolean) {
  const placement = createAiSitePlacement({
    state: createBridgeState(),
    mapWidth: SIZE,
    mapHeight: SIZE,
    // The AI may build only at the gap's open cell.
    isPlacementBlocked: (x, y, width, height) => !(x === GAP.x && y === GAP.y && width === 1 && height === 1),
    // Units walk the foundation's cell; only the wall stops them.
    isCellPassableForUnit: (_unit, x, y) => inMap(x, y) && !wall(x, y),
    canBuild: () => true,
    unfinishedSites: () => [],
    unstartedFoundationCells: () => {
      if (!foundationIsWall) return null;
      const mask = new Uint8Array(SIZE * SIZE);
      mask[FOUNDATION.y * SIZE + FOUNDATION.x] = 1;
      return mask;
    },
  });
  return {
    anchor: placement.findBuildPlacementNear({ x: GAP.x, y: GAP.y + 2 }, 'watch-tower', [1]),
    stats: placement.stats,
  };
}

describe('the AI\'s seal guard and unstarted foundations (work 126)', () => {
  it('refuses the last gap beside an unstarted foundation, which will be a wall', () => {
    const { anchor, stats } = search(true);
    expect(anchor, 'the AI filled the last gap beside its unstarted foundation').toBeNull();
    expect(stats.refusedByGuard, 'the gap was not refused by the guard').toBeGreaterThan(0);
  });

  it('the control: read as open ground, the same gap is taken', () => {
    expect(search(false).anchor).toEqual(GAP);
  });
});

describe('the AI leaves room to finish what it starts', () => {
  // A 2×2 foundation against the east edge has exactly two free approach
  // cells to its west. The near House site covers them both. The rest of
  // the open ground would stay connected, so the seal guard alone passes it.
  function place({
    spare = false, isolated = false, fallback = false, unfinished = true,
    narrow = false, throughGate = false, ownGate = false,
  } = {}) {
    const placement = createAiSitePlacement({
      state: createBridgeState(),
      mapWidth: 10,
      mapHeight: 10,
      isPlacementBlocked: (x, y) => !(y === 4 && (x === 6 || (fallback && x === 0))),
      isCellPassableForUnit: (unit, x, y) => {
        if (throughGate && x === 7 && y === 3) return ownGate && unit === 1;
        if (x === 8 && y === 3) return spare || throughGate;
        if (x === 9 && y === 3) return isolated;
        // Leave a single neighbor of the candidate at (5,4).
        if (narrow && x >= 4) return x < 8 && (y === 4 || (x >= 6 && y === 5));
        return x < 8;
      },
      unstartedFoundationCells: () => null,
      canBuild: () => true,
      unfinishedSites: () => unfinished ? [{ x: 8, y: 4, width: 2, height: 2 }] : [],
    });
    return placement.findBuildPlacementNear({ x: 4, y: 4 }, 'house', [1]);
  }

  it('continues the search past a site that would bury the only approaches', () => {
    expect(place({ fallback: true })).toEqual({ x: 0, y: 4 });
    expect(place()).toBeNull();
  });

  it('does not count an isolated dry square as a way to reach the project', () => {
    expect(place({ isolated: true, fallback: true })).toEqual({ x: 0, y: 4 });
    expect(place({ isolated: true })).toBeNull();
  });

  it('checks a project even when the proposed building has just one free neighbor', () => {
    expect(place({ isolated: true, narrow: true, fallback: true })).toEqual({ x: 0, y: 4 });
  });

  it('can finish through an owned gate but cannot depend on a closed gate', () => {
    expect(place({ throughGate: true, ownGate: true })).toEqual({ x: 6, y: 4 });
    expect(place({ throughGate: true, ownGate: false })).toBeNull();
  });

  it.each([
    { layout: 'one gate', narrow: false, alternate: false, expectedX: 0, steps: 5 },
    { layout: 'one gate after the project is complete', narrow: false, alternate: false, expectedX: 0, steps: 5, finished: true },
    { layout: 'one gate and a narrow entrance', narrow: true, alternate: false, expectedX: 0, steps: 5 },
    { layout: 'two gates', narrow: false, alternate: true, expectedX: 4, steps: 10 },
  ])('preserves a builder’s route beyond a wall with $layout', ({ narrow, alternate, expectedX, steps, finished }) => {
    // The House at (4,4) covers no working cell of the project. It can
    // still shut off the builder's only route through the wall at x=6.
    const project = { x: 8, y: 4, width: 2, height: 2 };
    const passable = (unit: number, x: number, y: number): boolean => {
      if (x === 6) return unit === 1 && (y === 4 || (alternate && y === 7));
      if (narrow && x >= 3 && x < 6) return y === 4 || (x >= 4 && y === 5);
      return x < 6 || x === 7;
    };
    const placement = createAiSitePlacement({
      state: createBridgeState(),
      mapWidth: 10,
      mapHeight: 10,
      isPlacementBlocked: (x, y) => !(y === 4 && (x === 4 || x === 0)),
      isCellPassableForUnit: passable,
      unstartedFoundationCells: () => null,
      canBuild: () => true,
      unfinishedSites: () => finished ? [] : [project],
    });
    const walk = (houseX?: number) => {
      const open = Uint8Array.from({ length: 100 }, (_, index) => {
        const x = index % 10;
        const y = Math.floor(index / 10);
        if (houseX !== undefined && x >= houseX && x < houseX + 2 && y >= 4 && y < 6) return 0;
        return Number(passable(1, x, y));
      });
      return walkToSite({ width: 10, height: 10, open }, { x: 2, y: 4 }, project);
    };
    expect(walk()).toBe(5);
    expect(walk(4)).toBe(alternate ? 10 : Infinity);
    const site = placement.findBuildPlacementNear({ x: 6, y: 4 }, 'house', [1]);
    expect(site).toEqual({ x: expectedX, y: 4 });
    expect(walk(site!.x)).toBe(steps);
  });

  it('accepts that site with a third approach or when construction has finished', () => {
    expect(place({ spare: true })).toEqual({ x: 6, y: 4 });
    expect(place({ unfinished: false })).toEqual({ x: 6, y: 4 });
  });

  it('completes the Mill and second House inside Arena on the coverage lab settings', () => {
    const bridge = createSimulationBridge('arena', {
      forceAiForOwners: new Set([1]),
      disableAiAttacks: true,
      victory: 'conquest-only',
      resourcePreset: 'high',
      difficulty: 'hard',
    });
    // The Lumber Camp used to cover the Mill's last two approaches at
    // tick 300. The Mill never started and the second House took over
    // seven minutes, leaving owner 2 housed from 1:46 until 7:01.
    for (let tick = 0; tick < 1_800; tick++) bridge.step(100);
    const completed = bridge.getEconomyState().buildings.filter((b) => b.owner === 2 && b.isComplete);
    expect(completed.some((b) => b.buildingType === 'mill')).toBe(true);
    expect(completed.filter((b) => b.buildingType === 'house').length).toBeGreaterThanOrEqual(2);
  }, 120_000);
});

describe('the live AI\'s seal guard is handed every unstarted foundation (work 126)', () => {
  afterEach(() => {
    placementSearchInstrument.search = null;
  });

  it('every search made while the AI owns an unstarted foundation calls its cells walls', () => {
    const AI = 2;
    const bridge = createSimulationBridge(UNBUILT_FOUNDATIONS_AI_GUARD_SEED);
    let searchesBesideOne = 0;
    const cellsCalledFree: string[] = [];
    placementSearchInstrument.search = (origin, footprint, mapWidth, mapHeight, isBlocked, options = {}) => {
      if (options.isFree) {
        const unstarted = bridge.getEconomyState().buildings.filter((building) => (
          building.owner === AI && !building.isComplete && building.buildProgressTicks === 0
          && building.buildingType !== 'farm'
        ));
        if (unstarted.length > 0) searchesBesideOne += 1;
        for (const building of unstarted) {
          const size = buildingFootprint(building.buildingType);
          for (let y = building.y; y < building.y + size.height; y += 1) {
            for (let x = building.x; x < building.x + size.width; x += 1) {
              if (options.isFree(x, y)) cellsCalledFree.push(`${building.buildingType} (${x},${y})`);
            }
          }
        }
      }
      return findPlacementAnchorNear(origin, footprint, mapWidth, mapHeight, isBlocked, options);
    };
    for (let tick = 0; tick < 400 && searchesBesideOne < 3; tick += 1) bridge.step(100);
    expect(searchesBesideOne, 'the premise: the AI never searched while it owned an unstarted foundation')
      .toBeGreaterThan(0);
    expect(cellsCalledFree, 'the guard took an unstarted foundation\'s cells for open ground').toEqual([]);
  });
});
