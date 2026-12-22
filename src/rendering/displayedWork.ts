import { villagerModel } from '../game/content/villagerAppearance';
import { MAX_COALESCED_TICKS } from './unitStepCadence';
import { standAtMine } from './miningPositions';
import { axeTurn, toolReach } from './foundry/toolContact';
import type { ProjectedEntityView, UnitActiveVerb } from '../game/simulation/types';

export interface WorkSite {
  id: number;
  generation: number;
  workerX: number;
  workerY: number;
  verb: UnitActiveVerb;
  deliveryTick: number;
  mining?: ProjectedEntityView['mining'];
  lastBlow?: boolean;
  x: number;
  y: number;
  stepX: number;
  stepY: number;
  reach: number;
  oreCut?: ProjectedEntityView['oreCut'];
  stance?: { x: number; y: number; aim?: WorkDirection; low?: boolean; cut?: ProjectedEntityView['oreCut'] };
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
    if (worker.workTarget || !previous
        || worker.x !== previous.workerX || worker.y !== previous.workerY
        || target.id !== previous.id || target.generation !== previous.generation
        || x !== previous.x || y !== previous.y) return;
    // A slow frame may land directly on the credit. A return order at
    // that same time can also show a sack, but it adds nothing to it.
    const now = Math.floor(time);
    const m = previous.mining;
    if (m && worker.haulAmount !== undefined && worker.haulAmount > m.load
        && now - m.tick <= MAX_COALESCED_TICKS
        && now - m.tick === Math.ceil((m.cycle - m.progress) / m.rate)) {
      return { ...previous, lastBlow: true };
    }
    if (now === previous.deliveryTick) return previous;
    return;
  }
  if (worker.workTarget?.id !== target.id || worker.workTarget.generation !== target.generation) return;
  if (worker.activeVerb === 'chopping' && target.entityType !== 'tree') return;
  if (worker.activeVerb === 'mining' && target.entityType !== 'gold-mine' && target.entityType !== 'stone-mine') return;
  // Once a worker has a place, later arrivals fit around it. Changing
  // target, generation or either position releases the place immediately.
  const mining = worker.mining;
  if ((worker.activeVerb === previous?.verb || worker.activeVerb === 'butchering')
      && previous?.stance && target.id === previous.id
      && target.generation === previous.generation && x === previous.x && y === previous.y
      && worker.x === previous.workerX && worker.y === previous.workerY) {
    return { ...previous, mining, lastBlow: false, verb: worker.activeVerb, oreCut: target.oreCut, deliveryTick: Math.floor(time) + 1 };
  }
  const dx = x - worker.x, dy = y - worker.y;
  const distance = Math.hypot(dx, dy);
  // A distant job can be queued while still walking. A field can have
  // its worker standing inside it. Neither needs help reaching a surface.
  const carving = worker.activeVerb === 'butchering' || worker.activeVerb === 'striking';
  const tool = worker.activeVerb === 'chopping' || worker.activeVerb === 'mining';
  if ((distance < 0.001 && !carving && !tool) || distance > 2.05) return;
  const reach = worker.activeVerb === 'building' ? 0.97
    : worker.activeVerb === 'mining' ? .62 : worker.activeVerb === 'chopping' ? .38
    : carving ? .36
    : 0.74;
  const step = distance > 0 ? 1 - reach / distance : 0;
  return {
    id: target.id, generation: target.generation, workerX: worker.x, workerY: worker.y,
    verb: worker.activeVerb, mining,
    deliveryTick: worker.activeVerb === 'building' ? -1 : Math.floor(time) + 1,
    x, y, reach, oreCut: target.oreCut, stepX: dx * step, stepY: dy * step,
  };
}

export interface Worker {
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

// Pick a free place on arrival. Leave the previous workers in place.
function standAtResource(crew: Worker[], target: ProjectedEntityView): void {
  if (crew[0]!.site!.verb === 'mining') return standAtMine(crew, target);
  const taken = crew.filter(w => w.site!.stance);
  for (const worker of crew) {
    const site = worker.site!;
    if (site.stance) continue;
    const { view } = worker;
    const tree = site.verb === 'chopping';
    const tool = tree ? toolReach(target, view.id) : undefined;
    const start = Math.atan2(view.x - site.x, view.y - site.y);
    // Keep a gap over the body on the camera side of the circle.
    // A narrow trunk instead leaves eight equal places from the first axe.
    const meat = site.verb === 'striking' || site.verb === 'butchering';
    const anchor = tree ? taken[0] : undefined;
    const base = anchor ? Math.atan2(anchor.x - site.x, anchor.y - site.y) : start;
    const slots = meat ? 9 : anchor ? 8 : 24;
    const origin = meat ? Math.PI / 4 : base - Math.PI;
    let best = Infinity;
    for (let i = meat ? 1 : 0; i < slots; i++) {
      const angle = origin + i * 2 * Math.PI / slots;
      const reach = tool?.(angle);
      const radius = reach ?? site.reach;
      const dx = radius * Math.sin(angle), dy = radius * Math.cos(angle);
      const x = site.x + dx, y = site.y + dy;
      let cost = .65 * (1 - Math.cos(angle - start)) + 3 * Math.max(0, .32 - Math.abs(dx - dy)) ** 2;
      if (tool) {
        cost = .28 * (1 - Math.cos(angle - start)) + .08 * Math.max(0, .5 - Math.abs(dx - dy));
        cost += .7 * Math.max(0, .27 - dx - dy);
        if (!reach) cost += 2;
      }
      if (dx + dy > 0) cost += 7 * Math.max(0, .5 - Math.abs(dx - dy)) ** 2;
      if (cost >= best) continue;
      for (const peer of taken) {
        const u = x - peer.x, v = y - peer.y;
        const across = u - v, down = (u + v) * .5;
        cost += 100 * Math.max(0, .31 - Math.hypot(u, v)) ** 2;
        cost += 21 * Math.max(0, .53 - Math.hypot(across, down)) ** 2
          + 4 * Math.max(0, .32 - Math.abs(across)) ** 2;
      }
      if (cost < best) {
        worker.x = x;
        worker.y = y;
        best = cost;
      }
    }
    site.stance = { x: worker.x, y: worker.y };
    taken.push(worker);
  }
}

export function spaceWorkCrews(
  units: Worker[], limit: number, sites: Map<number, ProjectedEntityView>,
): Map<number, Worker[]> {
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
    const { id, verb } = crew[0]!.site!;
    if (crew.length <= 8 && (verb === 'striking' || verb === 'butchering' || verb === 'chopping' || verb === 'mining')) {
      standAtResource(crew, sites.get(id)!);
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
const lowPicks = new WeakSet<ProjectedEntityView>();
const lastBlows = new WeakSet<ProjectedEntityView>();
const finishing = new WeakMap<ProjectedEntityView, UnitActiveVerb>();

// Only the drawn frame keeps the last pose. No order, target or work
// progress is added to the simulation, HUD or replay.
export function finishingStroke(view: ProjectedEntityView): UnitActiveVerb | undefined {
  return finishing.get(view);
}

// The full load replaces the gather task on the tick of contact.
export function finalPickContact(view: ProjectedEntityView): boolean {
  return lastBlows.has(view);
}

export function lowPick(view: ProjectedEntityView): boolean {
  return lowPicks.has(view);
}

export function faceWorkCrews(
  frame: ProjectedEntityView[], groups: Map<number, Worker[]>,
): void {
  for (const crew of groups.values()) {
    for (const worker of crew) {
      const shown = frame[worker.index]!, site = worker.site!;
      if (!shown.activeVerb) {
        finishing.set(shown, site.verb);
        if (site.lastBlow && (shown.haul === 'gold' || shown.haul === 'stone')) lastBlows.add(shown);
      }
      if (site.verb === 'mining' && (site.stance?.low ?? site.oreCut === 3)) lowPicks.add(shown);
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
      if (site.verb === 'chopping') {
        const yaw = Math.atan2(dx, dy) + axeTurn(shown.id);
        headings.set(shown, [Math.sin(yaw), Math.cos(yaw)]);
      } else headings.set(shown, site.stance?.aim ?? [dx / length, dy / length]);
    }
  }
}

export function unitWorkDirection(view: ProjectedEntityView): WorkDirection | undefined {
  return headings.get(view);
}
