import { villagerModel } from '../game/content/villagerAppearance';
import { aimWorkpiece } from './workpieceAim';
import type { ProjectedEntityView, UnitActiveVerb } from '../game/simulation/types';

export interface WorkSite {
  id: number;
  generation: number;
  workerX: number;
  workerY: number;
  verb: UnitActiveVerb;
  deliveryTick: number;
  x: number;
  y: number;
  stepX: number;
  stepY: number;
  reach: number;
  stance?: { x: number; y: number };
}

export type WorkDirection = readonly [number, number];

// The renderer can only consult this frame. A command alone never reveals
// the destination, and a remembered building cannot guide a worker.
export function visibleWorkSites(frame: readonly ProjectedEntityView[]): Map<number, ProjectedEntityView> {
  const sites = new Map<number, ProjectedEntityView>();
  for (const view of frame) {
    if (!view.isMemory && view.kind !== 'tile') sites.set(view.id, view);
  }
  return sites;
}

// Roots, including single-cell resources, gain the same half-cell offset
// when drawn. For a building, aim just inside the nearest stretch of wall.
function nearSide(value: number, min: number, size: number): number {
  const center = min + (size - 1) / 2;
  const extent = Math.max(0, (size - 1) / 2 - 0.15);
  return Math.max(center - extent, Math.min(center + extent, value));
}

export function workSite(
  worker: ProjectedEntityView,
  target: ProjectedEntityView | undefined,
  time: number,
  previous?: WorkSite,
): WorkSite | undefined {
  if (!target) return;
  const x = nearSide(worker.x, target.x, target.footprintWidth);
  const y = nearSide(worker.y, target.y, target.footprintHeight);
  // A worker standing within reach of both the resource and the storehouse
  // can deposit in one tick without ever walking. Keep the crew's positions
  // and hold the previous pose without starting another stroke.
  if (!worker.activeVerb) {
    if (worker.workTarget || !previous || Math.floor(time) !== previous.deliveryTick
        || worker.x !== previous.workerX || worker.y !== previous.workerY
        || target.id !== previous.id || target.generation !== previous.generation
        || x !== previous.x || y !== previous.y) return;
    return previous;
  }
  if (worker.workTarget?.id !== target.id || worker.workTarget.generation !== target.generation) return;
  // Once a butcher has a place, later arrivals fit around it. Changing
  // target, generation or either position releases the place immediately.
  if ((worker.activeVerb === 'butchering' || worker.activeVerb === 'striking')
      && previous?.stance && target.id === previous.id
      && target.generation === previous.generation && x === previous.x && y === previous.y
      && worker.x === previous.workerX && worker.y === previous.workerY) {
    return { ...previous, verb: worker.activeVerb, deliveryTick: Math.floor(time) + 1 };
  }
  const dx = x - worker.x, dy = y - worker.y;
  const distance = Math.hypot(dx, dy);
  // A distant job can be queued while still walking. A field can have
  // its worker standing inside it. Neither needs help reaching a surface.
  const carving = worker.activeVerb === 'butchering' || worker.activeVerb === 'striking';
  if ((distance < 0.001 && !carving) || distance > 2.05) return;
  const reach = worker.activeVerb === 'building' ? 0.97
    : worker.activeVerb === 'mining' ? 0.86
    : carving ? (worker.activeVerb === 'striking' ? .36 : .52)
    : 0.74;
  const step = distance > 0 ? 1 - reach / distance : 0;
  return {
    id: target.id, generation: target.generation, workerX: worker.x, workerY: worker.y,
    verb: worker.activeVerb,
    deliveryTick: worker.activeVerb === 'building' ? -1 : Math.floor(time) + 1,
    x, y, reach, stepX: dx * step, stepY: dy * step,
  };
}

interface Worker {
  index: number;
  x: number;
  y: number;
  view: ProjectedEntityView;
  site?: WorkSite;
}

// Working in a row on one deposit often puts three hats in a single
// column. Try nearby foot positions in the same bounded space as walk
// separation. Keep the tool within reach and leave room above each hat.
// This only runs for small crews that share one site.
function placeWorker(worker: Worker, crew: Worker[], limit: number): void {
  const { x, y, reach } = worker.site!;
  let best = Infinity;
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const dx = i * limit / 2, dy = j * limit / 2;
      const px = worker.view.x + dx, py = worker.view.y + dy;
      const radius = Math.hypot(px - x, py - y);
      const inside = Math.max(0, reach * 0.76 - radius);
      let cost = (reach - radius) ** 2 + 9 * inside ** 2 + 0.11 * (dx * dx + dy * dy);
      if (cost >= best) continue;
      for (const peer of crew) {
        if (peer === worker) continue;
        const u = px - peer.x, v = py - peer.y;
        const across = Math.abs(u - v), down = Math.abs(u + v) / 2;
        const crowd = Math.max(0, 0.75 - Math.hypot(across, 0.85 * down));
        const column = Math.max(0, 0.54 - across);
        cost += 4 * crowd ** 2 + 2.3 * column ** 2 * Math.max(0, 1.12 - down);
      }
      if (cost < best) {
        worker.x = px;
        worker.y = py;
        best = cost;
      }
    }
  }
}

// Pick a free place at the animal for each new arrival. A worker who
// already has a foothold keeps it, even when the crew or order changes.
function standAtAnimal(crew: Worker[]): void {
  const taken = crew.filter(w => w.site!.stance);
  for (const worker of crew) {
    const site = worker.site!;
    if (site.stance) continue;
    const { view } = worker;
    const start = Math.atan2(view.x - site.x, view.y - site.y);
    let best = Infinity;
    for (let ring = 0; ring <= Math.min(2, taken.length); ring++) {
      const radius = site.reach + ring * .18;
      // Prefer a short step and a clear view across the work. Try every
      // bearing before using the wider ring for a crowded animal.
      for (let i = -12; i < 12; i++) {
        const angle = start + i * Math.PI / 12;
        const dx = radius * Math.sin(angle), dy = radius * Math.cos(angle);
        const x = site.x + dx, y = site.y + dy;
        let cost = .009 * i * i + ring * .34 + 3 * Math.max(0, .32 - Math.abs(dx - dy)) ** 2;
        if (dx + dy > 0) cost += 7 * Math.max(0, .5 - Math.abs(dx - dy)) ** 2;
        if (cost >= best) continue;
        for (const peer of taken) {
          const u = x - peer.x, v = y - peer.y;
          const across = u - v, down = (u + v) * .5;
          cost += 21 * Math.max(0, .53 - Math.hypot(across, down)) ** 2
            + 4 * Math.max(0, .32 - Math.abs(across)) ** 2;
        }
        if (cost < best) {
          worker.x = x;
          worker.y = y;
          best = cost;
        }
      }
    }
    site.stance = { x: worker.x, y: worker.y };
    taken.push(worker);
  }
}

export function spaceWorkCrews(units: Worker[], limit: number): Map<number, Worker[]> {
  const groups = new Map<number, Worker[]>();
  for (const worker of units) {
    if (!worker.site) continue;
    const id = worker.site.id;
    const crew = groups.get(id);
    if (crew) crew.push(worker);
    else groups.set(id, [worker]);
  }
  for (const crew of groups.values()) {
    crew.sort((a, b) => a.view.id - b.view.id);
    const verb = crew[0]!.site!.verb;
    if (crew.length <= 8 && (verb === 'striking' || verb === 'butchering')) {
      standAtAnimal(crew);
      continue;
    }
    if (crew.length < 2) continue;
    if (crew.length > 8) continue;
    for (let pass = 0; pass < 2; pass++) {
      for (const worker of crew) if (!worker.site?.stance) placeWorker(worker, crew, limit);
    }
  }
  return groups;
}

// Derive heading after spacing so workers side by side converge on the
// same target without having to stand on top of each other.
const headings = new WeakMap<ProjectedEntityView, WorkDirection>();
const finishing = new WeakMap<ProjectedEntityView, UnitActiveVerb>();

// Only the drawn frame keeps the last pose. No order, target or work
// progress is added to the simulation, HUD or replay.
export function finishingStroke(view: ProjectedEntityView): UnitActiveVerb | undefined {
  return finishing.get(view);
}

export function faceWorkCrews(
  frame: ProjectedEntityView[], groups: Map<number, Worker[]>, sites: Map<number, ProjectedEntityView>,
): void {
  for (const [id, crew] of groups) {
    const target = sites.get(id)!;
    const cut: { x: number; y: number }[] = [];
    for (const worker of crew) {
      const shown = frame[worker.index]!, site = worker.site!;
      if (!shown.activeVerb) finishing.set(shown, site.verb);
      const dx = site.x - shown.x, dy = site.y - shown.y;
      const length = Math.hypot(dx, dy);
      if (length <= .001) continue;
      if (site.verb === 'striking' || site.verb === 'butchering') {
        // Turn the leading hand toward the middle of the body. The left
        // and right blades reach different points in the action clip.
        const yaw = Math.atan2(dx, dy) + (villagerModel(shown.id) === 'matron' ? -.285 : .38);
        headings.set(shown, [Math.sin(yaw), Math.cos(yaw)]);
        continue;
      }
      const piece = aimWorkpiece(shown, site.verb, target, dx / length, dy / length, length, crew, cut);
      headings.set(shown, piece ? [piece.dx, piece.dy] : [dx / length, dy / length]);
    }
  }
}

export function unitWorkDirection(view: ProjectedEntityView): WorkDirection | undefined {
  return headings.get(view);
}
