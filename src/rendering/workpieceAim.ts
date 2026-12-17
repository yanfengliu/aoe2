import type { ProjectedEntityView, UnitActiveVerb } from '../game/simulation/types';
import { villagerModel } from '../game/content/villagerAppearance';

interface Foot { x: number; y: number }

interface Workpiece extends Foot {
  model: 'splitBillet' | 'goldFragment' | 'stoneFragment';
  height: number;
  dx: number;
  dy: number;
}

const pieces = new WeakMap<ProjectedEntityView, Workpiece>();

export function workpieceFor(view: ProjectedEntityView): Workpiece | undefined {
  return pieces.get(view);
}

// The lowest point on the cutting edge in each authored stroke, in tiles
// to the side, forward and up from the feet. One rig leads with the other
// hand. The triangle tests check these offsets against the animated tools.
function strikingPoint(wood: boolean, left: boolean) {
  if (wood) return left ? [.085, .302, .151] as const : [-.101, .272, .218] as const;
  return left ? [.091, .267, .124] as const : [-.107, .251, .19] as const;
}

/** A loose piece from the visible site when a second rank cannot reach
 * its main face. Turn a little to leave the next worker's feet clear. */
export function aimWorkpiece(
  view: ProjectedEntityView, verb: UnitActiveVerb, target: ProjectedEntityView,
  dx: number, dy: number, distance: number, crew: Foot[], cut: Foot[],
): Workpiece | undefined {
  if (view.isMemory || target.kind !== 'resource' || target.isMemory) return;
  const wood = target.entityType === 'tree' && verb === 'chopping';
  const ore = (target.entityType === 'gold-mine' || target.entityType === 'stone-mine') && verb === 'mining';
  if ((!wood && !ore) || distance <= (wood ? .49 : .69)) return;
  const [hand, reach, height] = strikingPoint(wood, villagerModel(view.id) === 'matron');
  const piece: Workpiece = {
    model: wood ? 'splitBillet' : target.entityType === 'gold-mine' ? 'goldFragment' : 'stoneFragment',
    x: 0, y: 0, dx, dy, height: height + .012,
  };
  const clearance = (x: number, y: number, points: Foot[], margin: number) => {
    let squared = margin * margin;
    for (const p of points) {
      const u = x - p.x, v = y - p.y;
      squared = Math.min(squared, u * u + v * v);
    }
    return margin - Math.sqrt(squared);
  };
  let best = Infinity;
  const consider = (offset: number) => {
    const c = Math.cos(offset), s = Math.sin(offset);
    const ux = dx * c + dy * s, uy = dy * c - dx * s;
    const x = view.x + ux * reach + uy * hand;
    const y = view.y + uy * reach - ux * hand;
    const cost = clearance(x, y, crew, .26) ** 2 + clearance(x, y, cut, .19) ** 2 + .003 * (1 - c);
    if (cost < best) {
      best = cost;
      piece.dx = ux;
      piece.dy = uy;
      piece.x = x;
      piece.y = y;
    }
  };
  consider(0);
  if (best > 0) {
    for (let step = 1; step <= 4; step++) {
      consider(step * Math.PI / 15);
      consider(-step * Math.PI / 15);
    }
  }
  pieces.set(view, piece);
  cut.push(piece);
  return piece;
}
