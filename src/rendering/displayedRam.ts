import type { ProjectedEntityView as View, ProjectedFrameView } from '../game/simulation/types';

type Ram = 'battering-ram' | 'capped-ram' | 'siege-ram';
export interface RamStance {
  id: number;
  face: string;
  width: number;
  height: number;
  cx: number;
  cy: number;
  sideX: number;
  sideY: number;
  reach: number;
  hitTick?: number;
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
    id: at.id, face: [wall.id, wall.generation, sideX, sideY].join(':'),
    cx, cy, width: w, height: h, sideX, sideY, reach, hitTick: at.attackAnimation?.tick,
    fromX: x, fromY: y, directionX, directionZ, distance,
    x: cx - directionX * distance, y: cy - directionZ * distance,
  };
}

// Sort along each visible wall, so a reload or a different enumeration of
// the same units gives the same set of places. The widest canopy spans
// 1.012 tiles. Flankers at a single opening turn in towards the jambs.
export function spaceRamLine(contacts: RamStance[]): void {
  const faces = new Map<string, RamStance[]>();
  for (const ram of contacts) {
    const list = faces.get(ram.face);
    if (list) list.push(ram);
    else faces.set(ram.face, [ram]);
  }
  for (const row of faces.values()) {
    if (row.length < 2) continue;
    const { sideX, sideY, cx, cy, width, height } = row[0]!;
    const along = (ram: RamStance) => sideX ? ram.fromY : ram.fromX;
    row.sort((a, b) => along(a) - along(b) || a.id - b.id);
    const span = sideX ? height : width;
    const centre = sideX ? cy : cx;
    const half = (row.length - 1) / 2;
    const limit = span / 2 - .116;
    const pitch = Math.min(1.052, (limit + .68) / half);
    // Keep widely spaced crews in their own lanes. Bound from both
    // ends of the wall before filling in a run of closer neighbours.
    let last = -Infinity;
    for (const [i, ram] of row.entries()) {
      const preferred = Math.floor(along(ram)) - centre;
      const min = Math.max(last + pitch, -limit - .68 + i * pitch);
      const max = limit + .68 - (row.length - 1 - i) * pitch;
      const place = row.length >= span ? (i - half) * pitch : Math.min(max, Math.max(min, preferred));
      last = place;
      const location = Math.min(limit, Math.max(-limit, place));
      const across = (location - place) / ram.reach;
      const normal = Math.sqrt(1 - across * across);
      ram.directionX = sideX ? -sideX * normal : across;
      ram.directionZ = sideY ? -sideY * normal : across;
      ram.x = cx + (sideX ? sideX * width / 2 : location) - ram.reach * ram.directionX;
      ram.y = cy + (sideY ? sideY * height / 2 : location) - ram.reach * ram.directionZ;
      ram.distance = ram.reach;
    }
  }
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
    return before?.fromX === x && before.fromY === y ? { ...before } : undefined;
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
  // Another attacker may finish the building while this blow is
  // still playing. Hold only the pose already seen on this track.
  if (hit && before && before.hitTick === hit.tick && before.cx === hit.targetX && before.cy === hit.targetY
    && before.fromX === x && before.fromY === y) return { ...before };
  if (hit && losses) {
    for (const loss of losses) {
      if (loss.tick !== hit.tick) continue;
      const contact = match(loss.building);
      if (contact) return contact;
    }
  }
}
