import type { ProjectedEntityView } from '../game/simulation/types';
import { toolReach } from './foundry/toolContact';
import type { Worker, WorkSite } from './displayedWork';

type Point = { x: number; y: number };
type Stance = NonNullable<WorkSite['stance']>;
interface Choice extends Stance { cost: number }
interface Plan { cost: number; places: Choice[] }

// A narrow trunk needs a head-on cut. The face of an outcrop is wider.
// Try approaching it directly and a short step either side, keeping the
// pick parallel to the original swing. Test the displaced blade on the mesh.
function choices(worker: Worker, target: ProjectedEntityView, shared: boolean): Choice[] {
  const site = worker.site!;
  const { view } = worker;
  const probe = toolReach(target, view.id);
  const start = Math.atan2(view.x - site.x, view.y - site.y);
  const places: Choice[] = [];
  for (const offset of shared ? [0, .16, -.16] : [0]) {
    for (let i = -12; i < 12; i++) {
      const angle = start + i * Math.PI / 12;
      const radius = probe(angle, offset);
      if (!radius) continue;
      const u = Math.sin(angle), v = Math.cos(angle);
      const dx = radius * u + offset * v, dy = radius * v - offset * u;
      const x = site.x + dx, y = site.y + dy;
      const shift = Math.max(Math.abs(x - view.x), Math.abs(y - view.y));
      const column = Math.abs(dx - dy);
      let cost = .28 * (1 - Math.cos(angle - start)) + .08 * Math.max(0, .5 - column);
      cost += .19 * Math.abs(offset) + (shared ? 1.8 : .9) * Math.max(0, shift - .43);
      if (dx + dy > 0) cost += 7 * Math.max(0, .5 - column) ** 2;
      places.push({ x, y, cost, aim: offset ? [-u, -v] : undefined });
    }
  }
  // No face at blade height, for example on a replacement resource.
  if (!places.length) places.push({ x: view.x + site.stepX, y: view.y + site.stepY, cost: 0 });
  return places;
}

function crowd(a: Point, b: Point): number {
  const u = a.x - b.x, v = a.y - b.y;
  const across = u - v, down = (u + v) * .5;
  const gap = Math.hypot(u, v);
  // Check body clearance on the ground, then the two hats as seen by
  // the player. A clear footprint can still hide a worker behind another.
  return (gap < .235 ? 4 : 0) + 100 * Math.max(0, .31 - gap) ** 2
    + 21 * Math.max(0, .69 - Math.hypot(across, down)) ** 2
    + 18 * Math.max(0, .32 - Math.abs(across)) ** 2;
}

// Only on arrival. Previously planted workers are fixed. For simultaneous
// arrivals retain the three best partial layouts. Committing to the first
// miner's closest face too early can force the third to cross the deposit.
export function standAtMine(crew: Worker[], target: ProjectedEntityView): void {
  const incoming = crew.filter(w => !w.site!.stance);
  if (!incoming.length) return;
  const planted = crew.filter(w => w.site!.stance);
  const distance = (w: Worker) => Math.hypot(w.view.x - target.x, w.view.y - target.y);
  incoming.sort((a, b) => distance(b) - distance(a) || a.view.id - b.view.id);
  let plans: Plan[] = [{ cost: 0, places: [] }];
  for (const worker of incoming) {
    const next: Plan[] = [];
    for (const candidate of choices(worker, target, crew.length > 1)) {
      let fixed = candidate.cost;
      for (const peer of planted) fixed += crowd(candidate, peer);
      for (const plan of plans) {
        let cost = fixed + plan.cost;
        for (const peer of plan.places) cost += crowd(candidate, peer);
        if (next.length === 3 && cost >= next[2]!.cost) continue;
        next.push({ cost, places: [...plan.places, candidate] });
        next.sort((a, b) => a.cost - b.cost);
        if (next.length > 3) next.pop();
      }
    }
    plans = next;
  }
  for (const [i, worker] of incoming.entries()) {
    const { x, y, aim } = plans[0]!.places[i]!;
    worker.x = x;
    worker.y = y;
    worker.site!.stance = { x, y, aim };
  }
}
