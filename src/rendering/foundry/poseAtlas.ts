import { groundPose } from './soleContact';
import { DataTexture, FloatType, Matrix4, RGBAFormat, type Vector3 } from 'three';
import type { AnimationFrames, Socket } from './decodeArtwork';

const bind = new Matrix4();
const MAX_JOINTS = 32;
const FLOATS_PER_JOINT = 12;
const STRIDE = MAX_JOINTS * FLOATS_PER_JOINT;
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

/** Interpolate affine rows directly. Each clip was sampled from a full skeleton
 * offline, so hundreds of actors never require hundreds of Object3D hierarchies.
 * The result is the same weighted combination as blending deformed positions. */
function apply(
  data: Float32Array,
  target: number,
  length: number,
  clip: Float32Array,
  cycle: number,
  weight: number,
): void {
  if (weight <= 0) return;
  const count = clip.length / length;
  const time = (cycle - Math.floor(cycle)) * count;
  const frame = Math.floor(time);
  const t = time - frame;
  const a = frame * length;
  const b = ((frame + 1) % count) * length;
  if (weight >= 1) {
    for (let i = 0; i < length; i++) {
      data[target + i] = clip[a + i] + t * (clip[b + i] - clip[a + i]);
    }
  } else {
    for (let i = 0; i < length; i++) {
      const value = clip[a + i] + t * (clip[b + i] - clip[a + i]);
      data[target + i] += weight * (value - data[target + i]);
    }
  }
}

function texture(data: Float32Array<ArrayBuffer>): DataTexture {
  const map = new DataTexture(data, STRIDE / 4, data.length / STRIDE, RGBAFormat, FloatType);
  map.needsUpdate = true;
  return map;
}

export class PoseAtlas {
  data: Float32Array<ArrayBuffer>;
  readonly sampler: { value: DataTexture };

  /** Joint transforms sampled for the current pose and over the atlas lifetime. */
  animatedJoints = 0;
  poseUpdates = 0;

  begin(): void {
    this.animatedJoints = 0;
  }

  constructor(capacity = 32) {
    this.data = new Float32Array(STRIDE * capacity);
    this.sampler = { value: texture(this.data) };
  }

  private row(slot: number): number {
    const offset = slot * STRIDE;
    if (offset >= this.data.length) {
      const grown = new Float32Array(Math.max(offset + STRIDE, this.data.length * 2));
      grown.set(this.data);
      this.data = grown;
      this.sampler.value.dispose();
      this.sampler.value = texture(grown);
    }
    return offset;
  }

  /** A rigid silhouette binds only joint zero, even in a former actor slot. */
  rigid(slot: number): void {
    const offset = this.row(slot);
    this.data.set(IDENTITY, offset);
  }

  private readonly relaxed = new Float32Array(STRIDE);

  /** Release a correction without jumping straight back to the baked pose. */
  blendCorrection(slot: number, weight: number, pose: () => void): void {
    if (weight <= 0) return;
    if (weight >= 1) return pose();
    const start = this.row(slot);
    this.relaxed.set(this.data.subarray(start, start + STRIDE));
    pose();
    for (let i = 0; i < STRIDE; i++) {
      const rest = this.relaxed[i]!;
      this.data[start + i] = rest + weight * (this.data[start + i]! - rest);
    }
  }

  copy(slot: number, from: PoseAtlas, source: number): void {
    const offset = this.row(slot);
    this.data.set(from.data.subarray(STRIDE * source, STRIDE * (source + 1)), offset);
  }

  write(
    slot: number,
    rig: AnimationFrames,
    idleCycle: number,
    stepCycle: number,
    moving: number,
    actionCycle: number,
    acting: number,
    mounted: boolean,
    actionClip = rig.action,
  ): void {
    const offset = this.row(slot);
    const length = rig.joints * FLOATS_PER_JOINT;
    this.animatedJoints += rig.joints;
    this.poseUpdates += rig.joints;
    if (mounted && rig.ride) {
      apply(this.data, offset, length, rig.ride, stepCycle, 1);
    } else {
      if (moving < 1) apply(this.data, offset, length, rig.idle, idleCycle, 1);
      apply(this.data, offset, length, rig.walk, stepCycle, moving);
      if (actionClip) apply(this.data, offset, length, actionClip, actionCycle, acting);
      if (rig.sole && !mounted) groundPose(this.data, offset, length, rig.sole);
    }
  }

  /** The CPU pick path follows the vertex shader's two weighted affine rows. */
  deform(slot: number, point: Vector3, primary: number, secondary: number, weight: number): void {
    const { x, y, z } = point;
    const a = this.data;
    const i = slot * STRIDE + primary * FLOATS_PER_JOINT;
    point.set(
      x * a[i] + y * a[i + 1] + z * a[i + 2] + a[i + 3],
      x * a[i + 4] + y * a[i + 5] + z * a[i + 6] + a[i + 7],
      x * a[i + 8] + y * a[i + 9] + z * a[i + 10] + a[i + 11],
    );
    if (weight <= 0) return;
    const j = slot * STRIDE + secondary * FLOATS_PER_JOINT;
    point.x += weight * (x * a[j] + y * a[j + 1] + z * a[j + 2] + a[j + 3] - point.x);
    point.y += weight * (x * a[j + 4] + y * a[j + 5] + z * a[j + 6] + a[j + 7] - point.y);
    point.z += weight * (x * a[j + 8] + y * a[j + 9] + z * a[j + 10] + a[j + 11] - point.z);
  }

  /** Compose the sampled skin rows with the upright prop frame in bind space.
   * The hand carries the object even during blends between actions. */
  socket(slot: number, rig: AnimationFrames, name: Socket, target: Matrix4): Matrix4 {
    const anchor = rig.sockets?.[name];
    if (!anchor) throw new Error('Missing attachment ' + name);
    return this.joint(slot, anchor[0], target).multiply(bind.fromArray(anchor, 1));
  }

  joint(slot: number, joint: number, target: Matrix4): Matrix4 {
    const a = this.data;
    const i = slot * STRIDE + joint * FLOATS_PER_JOINT;
    return target.set(
      a[i],
      a[i + 1],
      a[i + 2],
      a[i + 3],
      a[i + 4],
      a[i + 5],
      a[i + 6],
      a[i + 7],
      a[i + 8],
      a[i + 9],
      a[i + 10],
      a[i + 11],
      0,
      0,
      0,
      1,
    );
  }

  /** Apply the same pose adjustment to the skinned mesh and its sockets. */
  transformJoint(slot: number, joint: number, transform: Matrix4): void {
    this.setJoint(slot, joint, this.joint(slot, joint, bind).premultiply(transform));
  }

  /** Replace a solved joint with its bind-to-pose transform. */
  setJoint(slot: number, joint: number, matrix: Matrix4): void {
    const values = matrix.elements;
    const start = slot * STRIDE + joint * FLOATS_PER_JOINT;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) this.data[start + row * 4 + col] = values[col * 4 + row];
    }
  }

  /** Move a fitting within its parent's frame. Only the translation changes. */
  offsetJoint(slot: number, joint: number, delta: Vector3): void {
    const a = this.data;
    const i = slot * STRIDE + joint * FLOATS_PER_JOINT;
    a[i + 3] += delta.x;
    a[i + 7] += delta.y;
    a[i + 11] += delta.z;
  }

  /** Map the local X axis onto a line through two contact points.
   * The joint's origin stays on the vehicle centerline in bind space. */
  setJointXAxis(slot: number, joint: number, direction: Vector3): void {
    const a = this.data;
    const i = slot * STRIDE + joint * FLOATS_PER_JOINT;
    a[i] = direction.x;
    a[i + 4] = direction.y;
    a[i + 8] = direction.z;
  }

  commit(): void {
    this.sampler.value.needsUpdate = true;
  }

  dispose(): void {
    this.sampler.value.dispose();
  }
}
