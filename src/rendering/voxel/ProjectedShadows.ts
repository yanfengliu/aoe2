import {
  Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage,
  Mesh, MeshBasicMaterial, Sphere, SRGBColorSpace, Vector3,
} from 'three';
import type { InstanceBatchV1, RenderSnapshotV1 } from 'voxel/core';

import type { ModelFrame } from '../foundry/WorldModels';
import { LandscapeShade } from '../foundry/LandscapeShade';
import { SHADOW_OPACITY, SHADOW_WEDGE_GEOMETRY_KEY } from './aoeVoxelShadowWedge';

// Same conversion and final float precision as an sRGB8 instance tint.
const linear = Float32Array.from({ length: 256 }, (_, i) => new Color().setRGB(i / 255, 0, 0, SRGBColorSpace).r);

/** Take only our flat, unanimated wedges. Keep unsupported input on the
 * ordinary Voxel path, including batches that would exceed its limit. */
export function projectedBatch(snapshot: RenderSnapshotV1): InstanceBatchV1 | undefined {
  const batch = snapshot.batches.find(row => row.geometryKey === SHADOW_WEDGE_GEOMETRY_KEY);
  if (!batch || batch.animation || !batch.colors || batch.presentation
    || batch.instanceKeys.length > snapshot.descriptor.limits.maxInstancesPerBatch) return undefined;
  return batch;
}

function geometry(capacity: number): BufferGeometry {
  const result = new BufferGeometry();
  for (const name of ['position', 'color']) {
    result.setAttribute(name, new BufferAttribute(new Float32Array(9 * capacity), 3).setUsage(DynamicDrawUsage));
  }
  result.setAttribute('uv', new BufferAttribute(new Float32Array(6 * capacity), 2).setUsage(DynamicDrawUsage));
  result.setDrawRange(0, 0);
  result.boundingBox = new Box3();
  result.boundingSphere = new Sphere();
  return result;
}

/**
 * Software renderers pay a high setup cost for each one-triangle instance.
 * Expand the same ordered wedge lane into one stream. Keep both face passes
 * and depth writes so overlapping silhouettes still tint a pixel only once.
 */
export class ProjectedShadows {
  readonly mesh = new Mesh(geometry(0), new MeshBasicMaterial({
    transparent: true, opacity: SHADOW_OPACITY, vertexColors: true, side: DoubleSide,
  }));

  private readonly sunlight = new LandscapeShade();
  private last?: InstanceBatchV1;
  private readonly corner = new Vector3();

  constructor() {
    this.mesh.name = 'Projected shadows';
    this.mesh.visible = false;
  }

  update(batch?: InstanceBatchV1, frame: ModelFrame | null = null): void {
    if (batch === this.last) return;
    const count = batch?.instanceKeys.length ?? 0;
    this.mesh.visible = count > 0;
    if (!batch || !count) {
      this.mesh.geometry.setDrawRange(0, 0);
      this.last = batch;
      return;
    }
    const vertices = 3 * count;
    if (this.mesh.geometry.attributes.position!.count < vertices) {
      const grown = geometry(2 ** Math.ceil(Math.log2(count)));
      this.mesh.geometry.dispose();
      this.mesh.geometry = grown;
    }
    const g = this.mesh.geometry;
    const position = g.attributes.position as BufferAttribute;
    const color = g.attributes.color as BufferAttribute;
    const uv = g.attributes.uv as BufferAttribute;
    const mask = this.sunlight.index(frame);
    if (mask && !this.mesh.material.alphaMap) {
      this.mesh.material.alphaMap = mask;
      // Clear gaps must not write depth above another caster.
      this.mesh.material.alphaTest = 0.005;
      this.mesh.material.needsUpdate = true;
    }
    const bounds = g.boundingBox!.makeEmpty();
    const a = batch.matrices;
    for (let i = 0; i < count; i++) {
      const base = i * 16;
      // The pivoted wedge has local x/z corners (-½,-½), (½,-½), (-½,½).
      // Round its rotated offset before translating, as the vertex shader does.
      let norm2 = 0;
      for (let row = 0; row < 3; row++) {
        const at = base + row;
        const x = a[at]!, z = a[at + 8]!, t = a[at + 12]!;
        const start = i * 9 + row;
        position.array[start] = t + Math.fround((-x - z) * 0.5);
        position.array[start + 3] = t + Math.fround((x - z) * 0.5);
        position.array[start + 6] = t + Math.fround((z - x) * 0.5);
        const value = linear[batch.colors![i * 4 + row]!]!;
        color.array[start] = color.array[start + 3] = color.array[start + 6] = value;
      }
      if (mask) this.sunlight.write(batch.instanceKeys[i]!, position.array, uv.array as Float32Array, i);
      // Three sorts translucent objects by sphere centre. Match Voxel's
      // bounds for each pivoted wedge (radius √½ times the matrix norm).
      for (let column = 0; column < 12; column += 4) {
        const at = base + column;
        norm2 += a[at]! ** 2;
        norm2 += a[at + 1]! ** 2;
        norm2 += a[at + 2]! ** 2;
      }
      const radius = Math.sqrt(norm2) * Math.SQRT1_2;
      bounds.expandByPoint(this.corner.fromArray(a, base + 12).addScalar(-radius));
      bounds.expandByPoint(this.corner.fromArray(a, base + 12).addScalar(radius));
    }
    bounds.getBoundingSphere(g.boundingSphere!);
    g.setDrawRange(0, vertices);
    for (const attribute of mask ? [position, color, uv] : [position, color]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, vertices * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    this.last = batch;
  }

  dispose(): void {
    this.last = undefined;
    this.sunlight.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
