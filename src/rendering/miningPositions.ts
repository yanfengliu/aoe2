import type { ProjectedEntityView } from '../game/simulation/types';
import { toolReach, overhead } from './foundry/toolContact';
import type { Worker, WorkSite } from './displayedWork';

type Point = { x: number; y: number };
type Stance = NonNullable<WorkSite['stance']>;
interface Choice extends Stance {
  cost: number;
  from?: Point;
  bearing?: number;
}
interface Plan {
  cost: number;
  places: Choice[];
}

// A narrow trunk needs a head-on cut. The face of an outcrop is wider.
// Try approaching it directly and a short step either side, keeping the
// pick parallel to the original swing. Test the displaced blade on the mesh.
function choices(worker: Worker, target: ProjectedEntityView, shared: boolean, small: boolean): Choice[] {
  const site = worker.site!;
  const { view } = worker;

  const start = Math.atan2(view.x - site.x, view.y - site.y);
  const places: Choice[] = [];
  const refine = shared && (small || site.stance);
  const half = refine ? 36 : 12;
  const previous = site.stance;
  const approach = previous ? Math.atan2(previous.x - site.x, previous.y - site.y) : start;
  // A worker at the face needs only a small change of course as a bed is cut back.
  const sector = previous ? Math.round(half * 0.34) : half;
  const first = previous ? Math.round(((approach - start) * half) / Math.PI) - sector : -half;
  const drops = site.stance ? [false, true] : [target.oreCut === 3];
  for (const low of drops) {
    const probe = toolReach(target, view.id, low);
    const overheadAt = overhead(target, view.id, low);
    for (const offset of refine ? [0, 0.08, -0.08, 0.16, -0.16, 0.23, -0.23] : shared ? [0, 0.16, -0.16] : [0]) {
      for (let i = first; i < first + 2 * sector; i++) {
        const angle = start + (i * Math.PI) / half;
        const radius = probe(angle, offset);
        if (!radius || Math.abs(offset) > 0.62 * radius) continue;
        const u = Math.sin(angle),
          v = Math.cos(angle);
        const dx = radius * u + offset * v,
          dy = radius * v - offset * u;
        if (dx * dx + dy * dy >= 0.96 * 0.96) continue;
        const x = site.x + dx,
          y = site.y + dy;
        const shift = Math.max(Math.abs(x - view.x), Math.abs(y - view.y));
        const column = Math.abs(dx - dy);
        let cost = 0.28 * (1 - Math.cos(angle - start)) + 0.08 * Math.max(0, 0.5 - column);
        cost += 0.19 * Math.abs(offset) + (shared ? 1.8 : 0.9) * Math.max(0, shift - 0.43);
        if (dx + dy > 0) cost += 7 * Math.max(0, 0.5 - column) ** 2;
        const outside = !previous && shared && small && shift >= 0.5;
        const penalty = outside ? 0 : overheadAt(angle, offset, radius);
        cost += 8.5 * Math.min(1, Math.max(0, penalty - 0.013) * 15);
        if (previous) cost += 28 * Math.hypot(x - previous.x, y - previous.y) + (low !== !!previous.low ? 0.7 : 0);
        if (shared && small && !previous) {
          if (outside) cost += 22 + 4 * (shift - 0.5);
          if (Math.hypot(dx, dy) <= 0.58) cost += 3.8;
        }
        places.push({
          x,
          y,
          cost,
          bearing: Math.atan2(dx, dy),
          low,
          from: previous,
          aim: offset ? [-u, -v] : undefined,
        });
      }
    }
  }
  // No face at blade height, for example on a replacement resource.
  if (!places.length) places.push({ x: view.x + site.stepX, y: view.y + site.stepY, cost: 0 });
  return places;
}

function cutsAcross(from: Point, to: Point, foot: Point): boolean {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const u = foot.x - from.x,
    v = foot.y - from.y;
  const step = dx * dx + dy * dy;
  const along = step ? Math.max(0, Math.min(1, (u * dx + v * dy) / step)) : 0;
  return (u - along * dx) ** 2 + (v - along * dy) ** 2 < 0.232 ** 2;
}

function crowd(a: Choice, b: Point & { from?: Point; bearing?: number }, small: boolean): number {
  const u = a.x - b.x,
    v = a.y - b.y;
  const across = Math.abs(u - v),
    down = (u + v) * 0.5;
  const gap = Math.sqrt(u * u + v * v);
  const screen = Math.sqrt(across * across + down * down);
  // Check body clearance on the ground, then the two hats as seen by
  // the player. In a short row try to give each pick its own column.
  if (gap < 0.235) return 40;
  if (a.from && !b.from && cutsAcross(a.from, a, b)) return 24;
  if (
    a.from &&
    b.from &&
    (cutsAcross(a.from, a, b.from) ||
      cutsAcross(b.from, b, a.from) ||
      cutsAcross(a.from, a, b) ||
      cutsAcross(b.from, b, a))
  )
    return 24;
  // Without a spread in bearing, the second row can swing a tool
  // through the first row when the remaining face recedes.
  const stacked =
    a.bearing !== undefined && b.bearing !== undefined && !small
      ? Math.max(0, Math.cos(a.bearing - b.bearing) - 0.9)
      : 0;
  const hats = small && screen <= 19 / 32 ? 3.8 : 0;
  const tools = small && across <= 10 / 32 ? 3.7 : 0;
  return (
    70 * stacked +
    hats +
    tools +
    100 * Math.max(0, 0.31 - gap) ** 2 +
    21 * Math.max(0, 0.69 - screen) ** 2 +
    18 * Math.max(0, 0.32 - across) ** 2
  );
}

// Three arrivals can usually stand on the same face without obscuring
// one another. Try the alternatives by increasing cost. Once the running
// cost exceeds a complete arrangement, no further candidate can improve it.
function fitRow(rows: Choice[][]): Choice[] {
  let best: Choice[] = [],
    limit = Infinity;
  for (const row of rows) row.sort((a, b) => a.cost - b.cost);
  const remaining = rows.map((_, i) => rows.slice(i + 1).reduce((sum, row) => sum + row[0]!.cost, 0));
  const trail: Choice[] = [];
  function visit(index: number, cost: number): void {
    if (index === rows.length) {
      best = trail.slice();
      limit = cost;
      return;
    }
    const row = rows[index]!;
    for (let i = 0; i < row.length; i++) {
      const candidate = row[i]!;
      let total = cost + candidate.cost;
      if (total + remaining[index]! >= limit) break;
      if (index > 0) total += crowd(candidate, trail[0]!, true);
      if (index > 1 && total < limit) total += crowd(candidate, trail[1]!, true);
      if (total >= limit) continue;
      trail.push(candidate);
      visit(index + 1, total);
      trail.pop();
    }
  }
  visit(0, 0);
  return best;
}

// On a larger team bound the cost of arrival by retaining only the
// three best partial layouts. Never displace someone already working.
function fitCrew(rows: Choice[][]): Choice[] {
  let plans: Plan[] = [{ cost: 0, places: [] }];
  for (const row of rows) {
    const next: Plan[] = [];
    for (const candidate of row) {
      if (next.length === 3 && candidate.cost + plans[0]!.cost >= next[2]!.cost) continue;
      for (const plan of plans) {
        let cost = candidate.cost + plan.cost;
        for (const peer of plan.places) cost += crowd(candidate, peer, false);
        if (next.length === 3 && cost >= next[2]!.cost) continue;
        next.push({ cost, places: [...plan.places, candidate] });
        next.sort((a, b) => a.cost - b.cost);
        if (next.length > 3) next.pop();
      }
    }
    plans = next;
  }
  return plans[0]!.places;
}

// A cut above an existing contact often leaves the whole stroke
// untouched. Keep the position exactly if that face is still there.
function stillInReach(worker: Worker, target: ProjectedEntityView): boolean {
  const site = worker.site!;
  const last = site.stance;
  if (!last) return false;
  if (last.cut === site.oreCut) return true;
  const dx = last.x - site.x,
    dy = last.y - site.y;
  const angle = last.aim ? Math.atan2(-last.aim[0], -last.aim[1]) : Math.atan2(dx, dy);
  const u = Math.sin(angle),
    v = Math.cos(angle);
  const reach = toolReach(target, worker.view.id, !!last.low)(angle, dx * v - dy * u);
  if (!reach || Math.abs(reach - (dx * u + dy * v)) > 0.002) return false;
  site.stance = { ...last, cut: site.oreCut };
  return true;
}

export function standAtMine(crew: Worker[], target: ProjectedEntityView): void {
  const incoming = crew.filter((w) => !stillInReach(w, target));
  if (!incoming.length) return;
  const planted = crew
    .filter((w) => !incoming.includes(w))
    .map((w) => ({
      x: w.x,
      y: w.y,
      bearing: Math.atan2(w.x - target.x, w.y - target.y),
    }));
  const distance = (w: Worker) => Math.hypot(w.view.x - target.x, w.view.y - target.y);
  incoming.sort((a, b) => distance(b) - distance(a) || a.view.id - b.view.id);
  const small = crew.length <= 3;
  const rows = incoming.map((worker) => {
    const places = choices(worker, target, crew.length > 1, small);
    for (const place of places) {
      for (const peer of planted) place.cost += crowd(place, peer, small);
      if (place.from) {
        for (const other of incoming) {
          const before = other.site!.stance;
          if (before && other !== worker && cutsAcross(place.from, place, before)) place.cost += 18;
        }
      }
    }
    return places;
  });
  const chosen = small && incoming.every((w) => !w.site!.stance) ? fitRow(rows) : fitCrew(rows);
  for (const [i, worker] of incoming.entries()) {
    const { x, y, aim, low } = chosen[i]!;
    worker.x = x;
    worker.y = y;
    worker.site!.stance = { x, y, aim, low, cut: worker.site!.oreCut };
  }
}
