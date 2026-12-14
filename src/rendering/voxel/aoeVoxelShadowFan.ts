import type { ShadowPoint, ShadowTriangle } from './aoeVoxelShadowShape';
import { SHADOW_PROJECTION as sun } from './aoeVoxelDaylight';

/** Compact triangle fan covering the projected tips of a stationary mesh.
 * A light mask cuts out gaps inside the outline. The winding agrees with
 * the ordinary projected wedges, including on double-sided materials. */
export function shadowFan(
  tips: readonly number[],
  x: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
  height: number,
): ShadowTriangle[] {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const points: ShadowPoint[] = [];
  for (let i = 0; i < tips.length; i += 3) {
    const px = tips[i]! * sx,
      pz = tips[i + 2]! * sz;
    const y = (tips[i + 1]! + height / 2) * sy;
    points.push({ x: x + c * px + s * pz + y * sun.x, z: z - s * px + c * pz + y * sun.z });
  }
  points.sort((a, b) => a.x - b.x || a.z - b.z);
  const hull: ShadowPoint[] = [];
  function append(p: ShadowPoint, start: number) {
    while (hull.length >= start + 2) {
      const a = hull[hull.length - 2]!,
        b = hull[hull.length - 1]!;
      if ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x) < -1e-10) break;
      hull.pop();
    }
    hull.push(p);
  }
  for (const point of points) append(point, 0);
  const start = hull.length - 1;
  for (let i = points.length - 2; i >= 0; i--) append(points[i]!, start);
  // The last corner repeats the first. Never emit the zero-area seam.
  const triangles: ShadowTriangle[] = [];
  for (let i = 2; i < hull.length - 1; i++) triangles.push([hull[0]!, hull[i - 1]!, hull[i]!]);
  return triangles;
}
