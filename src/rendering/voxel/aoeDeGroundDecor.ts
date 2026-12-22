import type { ProjectedFrameView } from '../../game/simulation/types';
import { shade, type VoxelPart } from './aoeVoxelRecipeTypes';

// The same eight neighbours as the Natural ground shader. A bit says
// "unknown". No terrain kind or colour crosses the visibility boundary.
const neighbours = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

export function shroudBoundary(frame: ProjectedFrameView, cells: number) {
  const { mapWidth, mapHeight } = frame;
  // Only allocate by the actual terrain list length. A synthetic frame
  // can describe sparse coverage of a much larger map.
  const dense = mapWidth * mapHeight === cells ? new Uint8Array(cells) : null;
  const sparse = dense ? null : new Set<number>();
  for (const list of [frame.exploredCells, frame.visibleCells]) {
    if (dense) {
      for (const cell of list) dense[cell] = 1;
    } else {
      for (const cell of list) sparse!.add(cell);
    }
  }
  function unknown(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= mapWidth || y >= mapHeight) return false;
    const key = y * mapWidth + x;
    return dense ? !dense[key] : !sparse!.has(key);
  }
  function maskAt(x: number, y: number): number {
    let mask = 0;
    for (let i = 0; i < neighbours.length; i++) {
      const [dx, dy] = neighbours[i]!;
      // Match the shader's extension of edge cells onto the bank.
      const u = Math.max(0, Math.min(mapWidth - 1, x + dx));
      const v = Math.max(0, Math.min(mapHeight - 1, y + dy));
      if (unknown(u, v)) mask |= 1 << i;
    }
    return mask;
  }
  return { maskAt, unknown };
}

// Quadratic coverage of one neighbour. It reaches zero with a
// horizontal tangent at the next cell boundary.
function weight(offset: number, direction: number) {
  if (direction === 0) return 0.5 + offset * (1 - offset);
  const ratio = direction === 1 ? offset : 1 - offset;
  return 0.5 * ratio * ratio;
}

function smoothStep(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

/** Land details use the light at their centre. Approximate the
 * shader's rolling falloff once per change of neighbourhood, with no extra
 * texture fetch or change to instance keys, animation or sort order. */
export function shadeAtShroud(parts: VoxelPart[], x: number, y: number, mask: number): VoxelPart[] {
  if (!mask) return parts;
  return parts.map((part) => {
    let squared = 1,
      outside = 0,
      north = 0,
      south = 0,
      east = 0,
      west = 0;
    const px = Math.max(0, Math.min(1, part.centerX - x)),
      pz = Math.max(0, Math.min(1, part.centerZ - y));
    for (let i = 0; i < neighbours.length; i++) {
      if ((mask & (1 << i)) === 0) continue;
      const [dx, dy] = neighbours[i]!;
      const u = Math.max(0, Math.abs(part.centerX - (x + dx + 0.5)) - 0.5);
      const v = Math.max(0, Math.abs(part.centerZ - (y + dy + 0.5)) - 0.5);
      const w = weight(px, dx) * weight(pz, dy);
      outside += w;
      if (dx === -1) west += w;
      if (dx === 1) east += w;
      if (dy === -1) north += w;
      if (dy === 1) south += w;
      squared = Math.min(squared, u * u + v * v);
    }
    // The largest contribution from one side at the cell centre is 1/8.
    // Scale opposing pairs by 8 squared, as in deRim.
    const pinch = 64 * (west * east + north * south);
    const exposure = pinch + outside;
    const distance = Math.sqrt(squared);
    const fade = smoothStep(distance / 0.845);
    const coast = fade * (1 - 0.54 * smoothStep((exposure - 0.22) / 0.68));
    const tip = smoothStep(distance / 0.22) * (0.345 + 0.022 * fade)
      * (1 - 0.18 * smoothStep((exposure - 1.75) / 0.69));
    const brightness = coast + (tip - coast) * smoothStep((pinch - 0.08) / 0.32);
    if (brightness === 1) return part;
    return { ...part, tint: shade(part.tint, brightness) };
  });
}
