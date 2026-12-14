import { BufferAttribute, Vector3, type BufferGeometry } from 'three';
import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../voxel/aoeVoxelGeometry';
import { AOE_DAYLIGHT } from '../voxel/aoeVoxelDaylight';

// The game looks along a fixed diagonal. Model viewers, turning sails,
// rotated gates and stretched lots must remain usable from other angles.
export function fixedBuildingView(cross: boolean, sx: number, sy: number, sz: number): boolean {
  return !cross && sx === sz && sx > 0 && sx <= 2 * sy;
}

/** One pass on upload, independent of zoom or pan. Leave the original
 * points in place for the projected outlines, bounds and building bars. */
export function trimBuildingFaces(geometry: BufferGeometry): void {
  const faces = geometry.index!.array;
  const points = geometry.getAttribute('position');
  const out = new Uint16Array(faces.length);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const sun = AOE_DAYLIGHT.sunOffset;
  const cameraY = ISO_TILE_HEIGHT / rise;
  let end = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const u = faces[i],
      v = faces[i + 1],
      w = faces[i + 2];
    a.fromBufferAttribute(points, u);
    b.fromBufferAttribute(points, v).sub(a);
    c.fromBufferAttribute(points, w).sub(a);
    const { x, y, z } = b.cross(c);
    // In model space each view direction's Y scales by sx/sy in
    // [0, 2]. The largest camera dot and smallest light dot over this
    // interval bound every eligible placement, including regional roofs.
    // Three draws front faces in the color pass and back faces in PCF
    // shadows. Leave a margin at grazing angles for raster precision.
    const size = b.length();
    const camera = x + z + 2 * Math.max(0, cameraY * y);
    const light = sun.x * x + sun.z * z + 2 * Math.min(0, sun.y * y);
    if (camera < -0.08 * size && light > 2 * size) continue;
    out[end++] = u;
    out[end++] = v;
    out[end++] = w;
  }
  if (end > 0 && end < faces.length) geometry.setIndex(new BufferAttribute(out.subarray(0, end), 1));
}
