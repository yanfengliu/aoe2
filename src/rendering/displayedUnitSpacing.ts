// Units have distinct sub-tile reservations (§12.6), but two walkers
// can have the same fine position on the way there. Work on the visible,
// interpolated roots only. The meshes, picks, health bars and shadows then
// all get the same position without moving a unit in the simulation.
import { faceWorkCrews, spaceWorkCrews, visibleWorkSites, workSite, type WorkSite } from './displayedWork';
import type { ShoreFooting } from './shoreFooting';
import { markRam, ramStance, rollToWall, spaceRamLine, type RamStance } from './displayedRam';
import type { ProjectedEntityView, ProjectedFrameView } from '../game/simulation/types';

// Only projections that have moved for readability need a second
// position. Keep it for the lifetime of the view, including a paused
// redraw, without changing the projected entity or storing a world.
const travel = new WeakMap<ProjectedEntityView, ProjectedEntityView>();

export function unitTravelSample(view: ProjectedEntityView): ProjectedEntityView {
  return travel.get(view) ?? view;
}

// After the shared cell stops moving a late arrival can still have
// several strides to a free cutting position. Only the displayed shift
// counts here. Mixing it into the path history would add a jump on exit.
const workSteps = new WeakMap<ProjectedEntityView, number>();

export function stepToWork(view: ProjectedEntityView): number {
  return workSteps.get(view) ?? 0;
}

interface Shift {
  time: number;
  across: number;
  down: number;
  site?: WorkSite;
  ram?: RamStance;
  axle?: { x: number; y: number; moving: boolean };
}

export interface UnitSpacingTrack {
  vx: number;
  vy: number;
  spacing?: { before?: Shift; current: Shift };
}

interface Root {
  index: number;
  view: ProjectedEntityView;
  x: number;
  y: number;
  density: number;
  site?: WorkSite;
  track: UnitSpacingTrack;
}

interface Pair {
  a: Root;
  b: Root;
  gap: number;
}

// About 15 pixels between hats on an unzoomed 64 by 32 diamond.
// Crowd corrections stay inside half a cell. A planted worker has its own stance.
const CLEARANCE = 0.46;
const LIMIT = 0.44;
const SWEEPS = 7;

function offset(root: Root, dx: number, dy: number) {
  if (root.site?.stance) return;
  const { x, y } = root.view;
  root.x = Math.max(x - LIMIT, Math.min(x + LIMIT, root.x + dx));
  root.y = Math.max(y - LIMIT, Math.min(y + LIMIT, root.y + dy));
}

function openPassage(a: Root, b: Root, gap: number) {
  const vx = a.track.vx - b.track.vx, vy = a.track.vy - b.track.vy;
  if (!vx && !vy) return;
  // The normal to the relative path stays on one side as the walkers
  // cross. A push directly away from the other foot would flip halfway.
  const u = (vy + vx) * -0.5, v = vx - vy;
  const length = Math.hypot(u, v);
  if (!length) return;
  const dx = a.view.x - b.view.x, dy = a.view.y - b.view.y;
  const across = dx - dy, down = (dx + dy) * 0.5;
  const pressure = gap * gap - across * across - down * down;
  if (pressure <= 0) return;
  const side = across * u + down * v < -1e-8 ? -1 : 1;
  const scale = side * pressure / (2 * gap * length);
  // Inverse 2:1 diamond projection. Positive depth moves both axes.
  const x = (v + u * 0.5) * scale, y = (v - u * 0.5) * scale;
  offset(a, x, y);
  offset(b, -x, -y);
}

// Seed ranks for stationary crowds. A deterministic lattice avoids
// relying on roundoff to break symmetry when many roots coincide.
function seedCrowds(roots: Root[]) {
  for (let lo = 0, hi; lo < roots.length; lo = hi) {
    const first = roots[lo]!;
    hi = lo + 1;
    while (hi < roots.length && roots[hi]!.x === first.x && roots[hi]!.y === first.y) hi++;
    const n = hi - lo;
    if (n < 3) continue;
    const columns = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / columns);
    const pitch = Math.min(0.35, 0.78 / (columns - 1));
    for (let j = 0; j < n; j++) {
      const row = Math.floor(j / columns);
      const width = Math.min(columns, n - row * columns);
      offset(roots[lo + j]!, (j % columns - (width - 1) / 2) * pitch, (row - (rows - 1) / 2) * pitch);
    }
  }
}

function separate({ a, b, gap }: Pair): void {
  const dx = a.x - b.x, dy = a.y - b.y;
  const across = dx - dy, down = (dx + dy) * 0.5;
  const squared = across * across + down * down;
  if (squared >= gap * gap) return;
  const distance = Math.sqrt(squared);
  if (distance < 0.00001) {
    // A tie has no natural direction. Favour opposite sides of the
    // screen and seed depth by identity so a larger group can use rows.
    const depth = (((a.view.id * 13 + b.view.id * 7) % 17) - 8) * 0.054;
    const x = -gap * (0.25 + depth * 0.5), y = gap * (0.25 - depth * 0.5);
    offset(a, x, y);
    offset(b, -x, -y);
  } else {
    const ratio = 0.5 * (gap - distance) / distance;
    offset(a, dx * ratio, dy * ratio);
    offset(b, -dx * ratio, -dy * ratio);
  }
}

// Keep the previous shift, including an ordinary frame with no crowd.
// Repeated syncs (a click or a selection change) re-use the same input.
// Rotate just two offsets for a track, even in a long-running match.
function beginSample(track: UnitSpacingTrack, time: number) {
  const history = track.spacing ??= { current: { time, across: 0, down: 0 } };
  if (history.current.time !== time) {
    const spare = history.before ?? { time, across: 0, down: 0 };
    history.before = history.current;
    history.current = spare;
    spare.time = time;
  }
  history.current.across = history.current.down = 0;
  history.current.site = undefined;
  history.current.ram = undefined;
  history.current.axle = undefined;
  return history;
}

// Limit only the extra shift when a walker turns or stops, never its travel.
function smoothShift(root: Root, rate: number): void {
  const { view, track } = root;
  const { before, current } = track.spacing!;
  if (!before || current.time <= before.time) return;
  const dx = root.x - view.x, dy = root.y - view.y;
  const du = dx - dy - before.across, dv = (dx + dy) * 0.5 - before.down;
  const travel = Math.hypot(du, dv);
  const limit = (current.time - before.time) * rate;
  if (travel <= limit) return;
  const u = before.across + du * limit / travel, v = before.down + dv * limit / travel;
  root.x = view.x + v + u / 2;
  root.y = view.y + v - u / 2;
}

/** Replace entries in the new list only. The common terrain array and the
 * simulation's projected views remain shared and untouched. */
export function spaceDisplayedUnits(
  frame: ProjectedEntityView[],
  time: number,
  trackOf: (view: ProjectedEntityView) => UnitSpacingTrack,
  footing?: ShoreFooting,
  sources: readonly ProjectedEntityView[] = frame,
  losses?: ProjectedFrameView['recentBuildingLosses'],
): void {
  const units: Root[] = [];
  let settling = false;
  let rams: RamStance[] | undefined;
  let sites: Map<number, ProjectedEntityView> | undefined;
  for (let i = 0; i < frame.length; i++) {
    const view = frame[i]!;
    if (view.kind !== 'unit' || view.layer !== 'unit' || view.isMemory) continue;
    const track = trackOf(view);
    const { before, current } = beginSample(track, time);
    if (view.entityType === 'battering-ram' || view.entityType === 'capped-ram' || view.entityType === 'siege-ram') {
      current.axle = { x: view.x, y: view.y, moving: !!(track.vx || track.vy) };
    }
    if (current.axle && (view.attackAnimation || view.contactFacing || before?.ram)) {
      current.ram = ramStance(sources[i]!, frame, losses, before?.ram);
      if (current.ram) (rams ??= []).push(current.ram);
    }
    if (before?.across || before?.down || current.ram) settling = true;
    const root: Root = { index: i, view, x: view.x, y: view.y, density: 0, track };
    const targetId = view.workTarget?.id ?? before?.site?.id;
    if (targetId !== undefined && view.entityType === 'villager'
        && !track.vx && !track.vy && !view.attackAnimation) {
      sites ??= visibleWorkSites(frame);
      const site = workSite(view, sites.get(targetId), time, before?.site);
      if (site) {
        current.site = root.site = site;
        if (site.stance) {
          root.x = site.stance.x;
          root.y = site.stance.y;
        } else offset(root, site.stepX, site.stepY);
        settling = true;
      }
    }
    units.push(root);
  }
  if (units.length < 2 && !settling && !footing) return;
  if (rams && rams.length > 1) spaceRamLine(rams);
  const crews = sites && spaceWorkCrews(units, LIMIT, sites);
  units.sort((a, b) => a.x - b.x || a.y - b.y || a.view.id - b.view.id);
  const pairs: Pair[] = [];
  let touched = false;
  for (let i = 1; i < units.length; i++) {
    const b = units[i]!;
    for (let j = i - 1; j >= 0; j--) {
      const a = units[j]!;
      const dx = b.x - a.x;
      if (dx > 1) break;
      const dy = b.y - a.y;
      if (Math.abs(dy) > 1) continue;
      const across = dx - dy, down = (dx + dy) * 0.5;
      if (across * across + down * down < CLEARANCE * CLEARANCE) {
        a.density++;
        b.density++;
        touched = true;
      }
      pairs.push({ a, b, gap: CLEARANCE });
    }
  }
  if (!touched && !settling && !footing) return;
  if (touched) {
    seedCrowds(units);
    for (const pair of pairs) {
      const { a, b } = pair;
      pair.gap = CLEARANCE / Math.sqrt(1 + 0.125 * (Math.max(1, a.density, b.density) - 1));
      openPassage(a, b, pair.gap);
    }
    for (let round = 0; round < SWEEPS; round++) {
      for (const pair of pairs) separate(pair);
    }
  }
  for (const root of units) {
    // Remember the destination, so a new arrival can still ease into place.
    if (root.site?.verb === 'butchering' || root.site?.verb === 'striking') {
      root.site.stance ??= { x: root.x, y: root.y };
    }
    smoothShift(root, 0.32);
  }

  // A turn or a stop can bring the two smoothed roots closer together
  // than either intended endpoint. Keep a smaller gap through that turn.
  for (const pair of pairs) pair.gap = 0.235;
  for (let round = 0; round < 4; round++) {
    for (const pair of pairs) separate(pair);
  }
  // In a dense queue the last four passes can compound a correction.
  // Allow a little give to preserve the gap, still within 2.56px per
  // frame at six frames a tick, independent of the underlying walk.
  if (pairs.length) for (const root of units) smoothShift(root, 0.48);
  for (const root of units) {
    const { view, index, track, site } = root;
    const current = track.spacing!.current;
    // A wall fixes the axle line for the entire swing. Store this
    // correction too so the usual release eases into the next walk.
    if (current.ram) {
      root.x = current.ram.x;
      root.y = current.ram.y;
    }
    current.across = (root.x - view.x) - (root.y - view.y);
    current.down = ((root.x - view.x) + (root.y - view.y)) * 0.5;
    // A bank moves the presented root only. It must not send a correction
    // back into the history of a crowd that is already dispersing.
    footing?.(root, current.ram);
    if (current.axle) rollToWall(root, current, track.spacing!.before);
    const { x, y } = root;
    if (site || current.ram || x !== view.x || y !== view.y) {
      const spaced = { ...view, x, y };
      if (current.ram) markRam(spaced, current.ram);
      const before = track.spacing!.before;
      if (site?.stance && view.activeVerb === 'butchering' && view.strikeTick === undefined && before) {
        const half = (current.across - before.across) / 2;
        const depth = current.down - before.down;
        const step = Math.hypot(depth + half, depth - half);
        if (step > 1e-5) workSteps.set(spaced, step);
      }
      travel.set(spaced, view);
      frame[index] = spaced;
    }
  }
  if (crews) faceWorkCrews(frame, crews);
}
