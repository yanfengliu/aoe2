import type { ProjectedEntityView as View, ProjectedFrameView } from '../game/simulation/types';

type Ram = 'battering-ram' | 'capped-ram' | 'siege-ram';
export interface RamStance {
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  directionX: number;
  directionZ: number;
  distance: number;
}

// Only the displayed copy carries the new heading. In particular, a
// witnessed enemy blow must never turn into a projected local order.
const stances = new WeakMap<View, RamStance>();
export function markRam(view: View, stance: RamStance) {
  stances.set(view, stance);
}
export function displayedRam(view: View) {
  return stances.get(view);
}

function outsideWall(at: View, type: Ram, wall: View): RamStance | undefined {
  // Each berth occupies one fine slot inside a walking cell. Its floor
  // tells us WHICH wall was reached, even if the wheel centre would be
  // drawn partly inside the building on the west and north sides.
  const { x, y } = at;
  const { x: left, y: top, footprintWidth: w, footprintHeight: h } = wall;
  const sideX = x < left ? -1 : x >= left + w ? 1 : 0;
  const sideY = y < top ? -1 : y >= top + h ? 1 : 0;
  if (Math.abs(sideX) + Math.abs(sideY) !== 1) return;
  const cx = left + (w - 1) / 2, cy = top + (h - 1) / 2;
  if (Math.abs(Math.floor(x) - cx) > (w + 1) / 2 || Math.abs(Math.floor(y) - cy) > (h + 1) / 2) return;

  // Keep the position along the face. Aim through its centre and
  // measure the reach along the shaft, including for an oblique blow.
  const reach = type === 'siege-ram' ? 1.04 : type === 'capped-ram' ? .985 : .93;
  const lane = (u: number, size: number) => Math.sign(u) * Math.min(Math.abs(u), size * .5 - .23);
  const dx = sideX ? -sideX * (w / 2 + reach) : lane(cx - x, w);
  const dy = sideY ? -sideY * (h / 2 + reach) : lane(cy - y, h);
  const length = Math.hypot(dx, dy);
  const directionX = dx / length, directionZ = dy / length;
  const distance = reach + (sideX ? w / (2 * Math.abs(directionX)) : h / (2 * Math.abs(directionZ)));
  return {
    fromX: x, fromY: y, directionX, directionZ, distance,
    x: cx - directionX * distance, y: cy - directionZ * distance,
  };
}

export function ramStance(
  at: View, frame: readonly View[], losses: ProjectedFrameView['recentBuildingLosses'], before?: RamStance,
): RamStance | undefined {
  const type = at.entityType;
  if (type !== 'battering-ram' && type !== 'capped-ram' && type !== 'siege-ram') return;
  const { attackAnimation: hit, contactFacing: aim, x, y } = at;
  if (hit && (hit.cancelTick !== undefined || hit.sourceX !== x || hit.sourceY !== y)) return;
  if (!hit && !aim) {
    // No teleport back to the old berth when a house falls or the
    // witnessed swing expires. Movement releases the carriage.
    return before?.fromX === x && before.fromY === y ? before : undefined;
  }

  const match = (b: View) => {
    if (b.kind !== 'building' || b.isMemory || b.owner === at.owner) return;
    const cx = b.x + (b.footprintWidth - 1) / 2, cy = b.y + (b.footprintHeight - 1) / 2;
    if (hit) {
      if (cx !== hit.targetX || cy !== hit.targetY) return;
    } else if (aim) {
      const dx = cx - x, dy = cy - y;
      if (Math.abs(aim[0] * dy - aim[1] * dx) > .00001 || aim[0] * dx + aim[1] * dy <= 0) return;
    }
    return outsideWall(at, type, b);
  };
  for (const building of frame) {
    const contact = match(building);
    if (contact) return contact;
  }
  if (hit && losses) {
    for (const loss of losses) {
      if (loss.tick !== hit.tick) continue;
      const contact = match(loss.building);
      if (contact) return contact;
    }
  }
}
