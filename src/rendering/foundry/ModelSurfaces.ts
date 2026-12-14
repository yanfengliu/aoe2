import { Matrix4, Vector3 } from 'three';

import type { ProjectedEntityView } from '../../game/simulation/types';
import { ISO_TILE_HEIGHT, ISO_TILE_WIDTH } from '../isometricProjection';
import { convexHull, VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise, type VoxelIsoPoint } from '../voxel/aoeVoxelGeometry';
import { tailOffset } from './submerged';
import type { ModelBatch } from './ModelBatch';
import type { PoseAtlas } from './poseAtlas';

const u = ISO_TILE_WIDTH / 2;
const v = ISO_TILE_HEIGHT / 2;

interface InstanceRange {
  actor: number;
  actorEnd: number;
  props: ModelBatch;
  prop: number;
  propEnd: number;
  bodyIsProp: boolean;
}

/** Read the same indexed positions, instance transforms and joint rows the
 * GPU presented. Only a click or a same-type selection needs CPU skinning.
 * The renderer checks the presented epoch and revision before either read. */
export class ModelSurfaces {
  private readonly slots: InstanceRange[] = [];
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private projected = new Float64Array(2048 * 3);
  private length = 0;

  constructor(
    private readonly actors: ModelBatch,
    private readonly poses: PoseAtlas,
  ) {}

  begin(): void {
    this.length = 0;
  }

  // One range per prepared entity, in the same order as the hit list.
  // Ghosts, fire, death poses, previews and fog memory cannot receive clicks.
  record(actor: number, props: ModelBatch, prop: number, propEnd: number, bodyIsProp = false): void {
    const index = this.length++;
    const row = (this.slots[index] ??= { actor, actorEnd: 0, props, prop, propEnd, bodyIsProp });
    row.actor = actor;
    row.actorEnd = this.actors.count;
    row.props = props;
    row.prop = prop;
    row.propEnd = propEnd;
    row.bodyIsProp = bodyIsProp;
  }

  private range(index: number): InstanceRange | undefined {
    if (index >= this.length) return;
    const row = this.slots[index];
    return row && (row.actor !== row.actorEnd || row.prop !== row.propEnd) ? row : undefined;
  }

  private project(batch: ModelBatch, slot: number) {
    const { mesh } = batch;
    const { position, joints } = mesh.geometry.attributes;
    const bend = batch.tailBend(slot);
    const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
    mesh.getMatrixAt(slot, this.m);
    const { vertexStart, vertexCount } = range;
    if (this.projected.length < vertexCount * 3) this.projected = new Float64Array(vertexCount * 3);
    const a = this.projected;
    const p = this.p;
    for (let i = 0, k = vertexStart; k < vertexStart + vertexCount; i += 3, k++) {
      p.fromBufferAttribute(position, k);
      if (bend) p.x += tailOffset(p.z, bend);
      if (joints) this.poses.deform(slot, p, joints.getX(k), joints.getY(k), joints.getZ(k));
      p.applyMatrix4(this.m);
      a[i] = (p.x - p.z) * u;
      a[i + 1] = (p.x + p.z) * v - p.y * rise;
      a[i + 2] = p.y;
    }
    return range;
  }

  private triangleHeight(batch: ModelBatch, slot: number, x: number, y: number): number {
    const { start, count, vertexStart } = this.project(batch, slot);
    const faces = batch.mesh.geometry.index!.array;
    const p = this.projected;
    let best = -Infinity;
    for (let i = start; i < start + count; i += 3) {
      const a = (faces[i] - vertexStart) * 3;
      const b = (faces[i + 1] - vertexStart) * 3;
      const c = (faces[i + 2] - vertexStart) * 3;
      const ax = p[a] - p[c],
        ay = p[a + 1] - p[c + 1];
      const bx = p[b] - p[c],
        by = p[b + 1] - p[c + 1];
      const area = ax * by - ay * bx;
      if (area >= -1e-10) continue; // clockwise in screen space
      const dx = x - p[c],
        dy = y - p[c + 1];
      const wa = (dx * by - dy * bx) / area;
      if (wa < -1e-8 || wa > 1.00000001) continue;
      const wb = (ax * dy - ay * dx) / area;
      if (wb < -1e-8 || wa + wb > 1.00000001) continue;
      best = Math.max(best, wa * p[a + 2] + wb * p[b + 2] + (1 - wa - wb) * p[c + 2]);
    }
    return best;
  }

  /** Undefined delegates to the ordinary voxel path, null means a miss.
   * Along an isometric sightline the higher surface is also nearer. */
  height(index: number, e: ProjectedEntityView, x: number, y: number): number | null | undefined {
    const row = this.range(index);
    if (!row) return;
    const w = e.footprintWidth,
      d = e.footprintHeight;
    const cx = e.x + w / 2,
      cz = e.y + d / 2;
    // Buildings fit their lot. Keep room for sails, a mount, or an outstretched arm.
    const span = (w + d) / 2 + 2;
    if (Math.abs(x - (cx - cz) * u) > span * u) return null;
    const dy = y - (cx + cz) * v;
    if (dy > span * v || dy < -span * v - rise * 6) return null;
    let best = -Infinity;
    for (let i = row.actor; i < row.actorEnd; i++) best = Math.max(best, this.triangleHeight(this.actors, i, x, y));
    for (let i = row.prop; i < row.propEnd; i++) best = Math.max(best, this.triangleHeight(row.props, i, x, y));
    return best >= -1e-5 ? best : null;
  }

  /** An explicit diagnostic read from the posed actor or vehicle. */
  matrix(index: number, part: string): number[] | null {
    const row = this.range(index);
    if (!row) return null;
    if (row.bodyIsProp || row.actor === row.actorEnd) {
      if (part !== 'model-body' || row.prop === row.propEnd) return null;
      return row.props.mesh.getMatrixAt(row.prop, this.m).elements.slice();
    }
    const slot = row.actorEnd - 1;
    this.actors.mesh.getMatrixAt(slot, this.m);
    if (part === 'model-body') return this.m.elements.slice();
    const rig = this.actors.rigAt(slot);
    if (!rig?.sockets) return null;
    const socket = part === 'model-hand' ? 'hand' : part === 'model-left-hand' ? 'left' : part === 'model-head' ? 'head' : null;
    if (!socket) return null;
    return this.m.multiply(this.poses.socket(slot, rig, socket, new Matrix4())).elements.slice();
  }

  /** Viewport visibility needs only the outline of each body and attachment. */
  outlines(index: number): VoxelIsoPoint[][] | undefined {
    const row = this.range(index);
    if (!row) return;
    const result: VoxelIsoPoint[][] = [];
    const add = (batch: ModelBatch, slot: number) => {
      const { vertexCount } = this.project(batch, slot);
      const points: VoxelIsoPoint[] = [];
      for (let i = 0; i < vertexCount * 3; i += 3) {
        if (this.projected[i + 2] >= 0) points.push({ x: this.projected[i], y: this.projected[i + 1] });
      }
      if (points.length >= 3) result.push(convexHull(points));
    };
    for (let i = row.actor; i < row.actorEnd; i++) add(this.actors, i);
    for (let i = row.prop; i < row.propEnd; i++) add(row.props, i);
    return result;
  }
}
