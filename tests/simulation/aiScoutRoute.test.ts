import { describe, expect, it } from 'vitest';
import { scoutWaypoint } from '../../src/game/simulation/bridge/systems/aiScoutRoute';

const start = { x: 8, y: 6 };
const grid = { width: 17, height: 13 };
const strip = (x: number) => x >= 3 && x <= 13;
const open = () => true;
const blocked = () => false;

describe('the next lookout point', () => {
  it('takes a detour through known cells without asking about obstacles in the dark', () => {
    const waypoint = scoutWaypoint(grid, start, 3, {
      explored: (x, y) => x <= 10 && y >= 1,
      passable: (x, y) => {
        if (x > 10 || y < 1) throw new Error('unexplored occupancy');
        return x !== 9 || y === 8;
      },
      dangerous: blocked,
    });
    expect(waypoint).toEqual({ x: 9, y: 8 });
  });

  it('chooses another side when the way is unsafe, cut off or covered by the other scout', () => {
    const first = scoutWaypoint(grid, start, 3, { explored: strip, passable: open, dangerous: blocked });
    expect(first).toEqual({ x: 11, y: 6 });
    for (const limit of ['risk', 'wall', 'reserved'] as const) {
      const waypoint = scoutWaypoint(grid, start, 3, {
        explored: strip,
        reserved: x => x > 13 && limit === 'reserved',
        passable: x => limit !== 'wall' || x !== 11,
        dangerous: x => limit === 'risk' && x === 11,
      });
      expect(waypoint).toEqual({ x: 5, y: 6 });
    }
  });

  it('stops when there is nothing more to see or no way out', () => {
    expect(scoutWaypoint(grid, start, 3, { explored: open, passable: open, dangerous: blocked })).toBeNull();
    expect(scoutWaypoint(grid, start, 3, { explored: strip, passable: blocked, dangerous: blocked })).toBeNull();
  });

  it('leaves a pocket by a detour when the only frontier is beyond a local walk', () => {
    const waypoint = scoutWaypoint({ width: 31, height: 12 }, { x: 3, y: 1 }, 3, {
      explored: x => x < 26,
      passable: (x, y) => x !== 5 || y === 10,
      dangerous: blocked,
    });
    expect(waypoint).toEqual({ x: 4, y: 3 });
  });

  it('breaks a long approach into steps a scout could already see at the start', () => {
    const waypoint = scoutWaypoint({ width: 100, height: 1 }, { x: 0, y: 0 }, 4, {
      explored: x => x < 15, passable: open, dangerous: blocked,
    });
    expect(waypoint).toEqual({ x: 4, y: 0 });
  });
});
