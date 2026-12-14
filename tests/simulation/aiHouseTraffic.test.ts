import { describe, expect, it } from 'vitest';
import type { Position } from 'civ-engine';

import { createAiSitePlacement } from '../../src/game/simulation/bridge/aiSitePlacement';
import { createBridgeState } from '../../src/game/simulation/bridge/bridgeState';
import { haulersForBuilder } from '../../src/game/simulation/bridge/houseTraffic';
import { findPlacementAnchorNear } from '../../src/game/simulation/bridge/placementSearch';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent, UnitComponent } from '../../src/game/simulation/types';

const town = { x: 16, y: 16 };
const near = { x: 10, y: 15 };
const next = { x: 23, y: 16 };
const same = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
const traffic = [
  { x: 9, y: 14, task: 'to-dropoff' as const },
  { x: 9, y: 15, task: 'to-resource' as const },
  { x: 9, y: 16, task: 'to-resource' as const },
];

interface Scenario {
  horizontal?: boolean;
  wall?: boolean;
  traffic?: typeof traffic;
  alternatives?: Position[];
  type?: 'house' | 'farm' | 'mill';
  protectProject?: boolean;
  opposite?: boolean;
}

function place({
  horizontal, wall = true, traffic: workers = traffic,
  type = 'house', alternatives = [next], protectProject, opposite,
}: Scenario = {}) {
  const orient = ({ x, y }: Position) => horizontal ? { x: y, y: x } : { x, y };
  const anchors = [near, ...alternatives].map(orient);
  const blocker = orient(opposite ? { x: 13, y: 16 } : { x: 8, y: 15 });
  // A project east of the other House site. Its only approach is (24,16).
  const project = { x: 25, y: 16, width: 1, height: 1 };
  const placement = createAiSitePlacement({
    state: createBridgeState(), mapWidth: 35, mapHeight: 35,
    canBuild: () => true,
    unfinishedSites: () => protectProject ? [project] : [],
    unstartedFoundationCells: () => null,
    isPlacementBlocked: (x, y) => !anchors.some(p => same(p, { x, y })),
    isCellPassableForUnit: (_id, x, y) => {
      if (x < 0 || x >= 35 || y < 0 || y >= 35) return false;
      if (wall && same(blocker, { x, y })) return false;
      if (protectProject && x >= 25 && Math.abs(x - 25) + Math.abs(y - 16) <= 1) return false;
      return true;
    },
    haulersForBuilder: () => workers.map(w => ({ ...orient(w), task: w.task })),
  });
  return placement.findBuildPlacementNear(town, type, [1]);
}

describe('leaving space for villagers carrying supplies', () => {
  it('reads only the builder’s own villagers on their way out or back', () => {
    const { world } = createSimulationBridge('aoe2-prototype');
    const team = (owner: number) => [...world.query('gatherer', 'unit')].filter(id => {
      const unit = world.getComponent<UnitComponent>(id, 'unit')!;
      return unit.owner === owner && unit.unitType === 'villager';
    });
    const [builder, returning, working] = team(1);
    const [enemy] = team(2);
    world.runMaintenance(() => {
      for (const id of world.query('gatherer')) {
        const prior = world.getComponent<GathererComponent>(id, 'gatherer')!;
        const task = id === working ? 'gathering' : id === returning ? 'to-dropoff'
          : id === builder || id === enemy ? 'to-resource' : 'idle';
        world.setComponent(id, 'gatherer', { ...prior, task });
      }
    });
    const at = (id: number) => world.getComponent<Position>(id, 'position');
    expect(haulersForBuilder(world, builder!)).toEqual([
      { ...at(builder!), task: 'to-resource' },
      { ...at(returning!), task: 'to-dropoff' },
    ]);
    expect(haulersForBuilder(world, enemy!)).toEqual([{ ...at(enemy!), task: 'to-resource' }]);
    expect(haulersForBuilder(world, -1)).toEqual([]);
  });

  it('prefers another legal house site in the next ring on either axis', () => {
    expect(place()).toEqual(next);
    expect(place({ horizontal: true })).toEqual({ x: next.y, y: next.x });
  });

  it('uses the first legal site if all alternatives are distant, blocked or absent', () => {
    expect(place({ alternatives: [] })).toEqual(near);
    expect(place({ alternatives: [{ x: 24, y: 16 }] })).toEqual(near);
    expect(place({ protectProject: true })).toEqual(near);
  });

  it('leaves open ground, light traffic, one direction and other buildings alone', () => {
    expect(place({ wall: false })).toEqual(near);
    expect(place({ traffic: traffic.slice(0, 2) })).toEqual(near);
    expect(place({ traffic: traffic.map(p => ({ ...p, task: 'to-resource' as const })) })).toEqual(near);
    expect(place({ type: 'farm' })).toEqual(near);
    expect(place({ type: 'mill' })).toEqual(near);
  });

  it('checks the whole footprint, including its far edge', () => {
    // The first site is now on the other side of the path, opposite a wall.
    const workers = traffic.map(p => ({ ...p, x: 12, y: p.y + 1 }));
    expect(place({ opposite: true, traffic: workers })).toEqual(next);
  });

  it('keeps the first legal site even when none is preferred', () => {
    const seen: Position[] = [];
    const first = findPlacementAnchorNear(town, { width: 2, height: 2 }, 35, 35, () => false, {
      preferred: site => { seen.push(site); return false; },
    });
    expect(first).toEqual({ x: 14, y: 14 });
    expect(seen).toHaveLength(16 + 24);
  });
});
