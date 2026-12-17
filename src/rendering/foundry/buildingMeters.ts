import { type BatchedMesh, Matrix4 } from 'three';
import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../voxel/aoeVoxelGeometry';
import { artwork, type ArtworkId } from './artwork';
import { setWindmillRotor } from './windshaft';

// Relative to the lot center, a point one unit farther back appears
// this much higher. Project the mesh in its actual orientation and scale.
const lift = ISO_TILE_HEIGHT / (2 * rise);
function up(m: Matrix4, column: number) {
  const e = m.elements;
  return e[column + 1] - lift * (e[column] + e[column + 2]);
}

interface Peak {
  x: number;
  y: number;
  z: number;
  height: number;
}

/** One per scenery batch. Reusing a building on a different plot
 * translates the result. A changed roof scale or wall axis invalidates it. */
export class BuildingMeters {
  private readonly peaks = new Map<number, Peak>();
  private readonly body = new Matrix4();
  private readonly rotor = new Matrix4();

  top(mesh: BatchedMesh, slot: number, model: ArtworkId, sails = true): number {
    const id = mesh.getGeometryIdAt(slot);
    mesh.getMatrixAt(slot, this.body);
    const ground = this.body.elements[13];
    const x = up(this.body, 0),
      y = up(this.body, 4),
      z = up(this.body, 8);
    const kept = this.peaks.get(id);
    if (kept && kept.x === x && kept.y === y && kept.z === z) return ground + kept.height;
    const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(id)!;
    const p = mesh.geometry.getAttribute('position');
    let height = 0;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++)
      height = Math.max(height, x * p.getX(i) + y * p.getY(i) + z * p.getZ(i));
    if (model === 'mill' && sails) height = Math.max(height, this.sweep(mesh, slot + 1));
    this.peaks.set(id, { x, y, z, height });
    return ground + height;
  }

  // The sails are submitted immediately after the mill. Each point traces
  // a circle about the shaft. Measure its highest projection over a whole
  // turn so neither the current angle nor frame rate can move the meter.
  private sweep(mesh: BatchedMesh, slot: number): number {
    setWindmillRotor(this.rotor, this.body, 0, artwork.mill, artwork.sails);
    const x = up(this.rotor, 0),
      y = up(this.rotor, 4),
      z = up(this.rotor, 8);
    const { origin, size } = artwork.sails;
    const cx = origin[0] + size[0] * 0.5,
      cy = origin[1];
    const hub = up(this.rotor, 12) - up(this.body, 12) - cx * x - cy * y;
    const radius = Math.hypot(x, y);
    const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
    const p = mesh.geometry.getAttribute('position');
    let highest = 0;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
      const r = Math.hypot(p.getX(i) + cx, p.getY(i) + cy);
      highest = Math.max(highest, hub + r * radius + p.getZ(i) * z);
    }
    return highest;
  }
}
