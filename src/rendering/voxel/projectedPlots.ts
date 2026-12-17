import { COLLAPSE_TICKS, type ProjectedFrameView } from '../../game/simulation/renderViewTypes';
import type { ProjectedEntityView } from '../../game/simulation/types';

// A foundation displaces surface detail on the same cells as the dirt
// painted beneath it. The softer ring of trampled grass is still land.
export function buildingPlot(entity: ProjectedEntityView) {
  return {
    x0: Math.floor(entity.x),
    y0: Math.floor(entity.y),
    w: Math.max(1, Math.round(entity.footprintWidth)),
    h: Math.max(1, Math.round(entity.footprintHeight)),
  };
}
type Plot = ReturnType<typeof buildingPlot>;
export type Occupied = (x: number, y: number) => boolean;

function indexPlots(plots: readonly Plot[]): Occupied | undefined {
  if (!plots.length) return;
  const rows = new Map<number, Set<number>>();
  const large: Plot[] = [];
  for (const p of plots) {
    // The largest normal lot is five cells across. Don't enumerate an
    // unbounded caller-supplied footprint or allocate from map dimensions.
    if (!Number.isSafeInteger(p.w * p.h) || p.w * p.h > 64) {
      large.push(p);
      continue;
    }
    for (let dy = 0; dy < p.h; dy++) {
      const y = p.y0 + dy;
      let row = rows.get(y);
      if (!row) {
        row = new Set();
        rows.set(y, row);
      }
      for (let dx = 0; dx < p.w; dx++) row.add(p.x0 + dx);
    }
  }
  return (x, y) => {
    if (rows.get(y)?.has(x)) return true;
    for (const p of large) if (x >= p.x0 && x < p.x0 + p.w && y >= p.y0 && y < p.y0 + p.h) return true;
    return false;
  };
}

export class ProjectedPlots {
  private revision = -1;
  private falling = false;
  private previous: Plot[] = [];
  private occupied: Occupied | undefined;

  // A building is a still entity. Motion, water and camera frames cannot
  // change plots. Selection or health can change the revision alone.
  update(
    poses: readonly { readonly entity: ProjectedEntityView }[], revision: number, frame?: ProjectedFrameView | null,
  ): Occupied | undefined {
    const losses = frame?.recentBuildingLosses;
    if (this.revision === revision && !this.falling && !losses?.length) return this.occupied;
    this.falling = !!losses?.length;
    const plots: Plot[] = [];
    let same = true;
    const include = (entity: ProjectedEntityView) => {
      const p = buildingPlot(entity);
      const old = this.previous[plots.length];
      if (!old || p.x0 !== old.x0 || p.y0 !== old.y0 || p.w !== old.w || p.h !== old.h) same = false;
      plots.push(p);
    };
    for (const { entity } of poses) if (entity.layer === 'building') include(entity);
    if (frame && losses) {
      for (const { tick, building } of losses) {
        if (frame.tick >= tick && frame.tick - tick < COLLAPSE_TICKS) include(building);
      }
    }
    if (!same || plots.length !== this.previous.length) {
      this.occupied = indexPlots(plots);
      this.previous = plots;
    }
    this.revision = revision;
    return this.occupied;
  }
}
