import type { Position } from 'civ-engine';
import { sightedRegion } from './aiSightedApproach';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// A Gold Rush defender lost its last mill and kept one villager alive,
// unseen and within walking distance, for 25 more minutes. Sweep the
// map without reading any survivor's position or changing ferry plans.
const scouts = 8;
const span = 4;
const ticksPerSector = 100;

type Reach = ReturnType<typeof sightedRegion>;

function searchPoint(
  deps: AiPhaseDeps, ctx: AiOwnerContext, first: number,
  reachable: Reach, reserved: Set<number>,
): Position | undefined {
  const { width, height } = ctx.activeWorld.grid;
  const columns = Math.ceil(width / span);
  const count = columns * Math.ceil(height / span);
  // Alternate the direction on each row so consecutive stops are close.
  // Prefer the center, but search the rest of a sector when it is blocked.
  for (let n = 0; n < count; n++) {
    const index = (first + n) % count;
    if (reserved.has(index)) continue;
    const row = Math.floor(index / columns);
    const col = row % 2 ? columns - 1 - index % columns : index % columns;
    const left = col * span, top = row * span;
    let best: Position | undefined;
    let distance = Infinity;
    for (let y = top; y < top + span; y++) {
      for (let x = left; x < left + span; x++) {
        const d = Math.abs(x - left - span / 2) + Math.abs(y - top - span / 2);
        if (d >= distance || !reachable(x, y) || deps.visibility.isVisible(ctx.owner, x, y)) continue;
        best = { x, y };
        distance = d;
      }
    }
    if (best) {
      reserved.add(index);
      return best;
    }
  }
  return undefined;
}

interface Scout {
  id: number;
  region: Reach;
}

function chooseScouts(deps: AiPhaseDeps, ctx: AiOwnerContext, party: readonly number[]): Scout[] {
  const { activeWorld } = ctx;
  const leaders: Scout[] = [], others: Scout[] = [];
  // The first eight soldiers may all be on the same island. Give each
  // connected region a searcher before doubling up. A seat can share
  // one flood per region because movers there have the same gate rights.
  for (const id of party) {
    const at = activeWorld.getComponent<Position>(id, 'position');
    if (!at) continue;
    const shared = leaders.find(s => s.region(at.x, at.y));
    if (shared) {
      if (others.length < scouts) others.push({ id, region: shared.region });
    } else {
      // A hidden wall must not disclose its plot by displacing a waypoint.
      // The mover checks the real path when it receives the order.
      const region = sightedRegion(deps, ctx, id, at);
      leaders.push({ id, region });
      if (leaders.length === scouts) break;
    }
  }
  return leaders.concat(others.slice(0, scouts - leaders.length));
}

export function searchAfterLastBuilding(deps: AiPhaseDeps, ctx: AiOwnerContext, party: readonly number[]): void {
  const { activeWorld, unitCommands, currentTick } = ctx;
  if (party.every(id => unitCommands.has(id))) return;
  const { width, height } = activeWorld.grid;
  const sectors = Math.ceil(width / span) * Math.ceil(height / span);
  const reserved = new Set<number>();
  const group = chooseScouts(deps, ctx, party);
  // Keep the same searchers while they walk. Derive their staggered
  // waypoints from simulation time so a save needs no new patrol state.
  for (const [i, { id, region }] of group.entries()) {
    if (unitCommands.has(id)) continue;
    const first = Math.floor(currentTick / ticksPerSector) + Math.floor(i * sectors / group.length);
    const next = searchPoint(deps, ctx, first, region, reserved);
    if (next) deps.submitUnitMoveIntention(id, next);
  }
}
