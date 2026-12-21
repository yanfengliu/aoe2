import { BufferAttribute, type BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import type { AnimationFrames } from './decodeArtwork';
import type { PoseAtlas } from './poseAtlas';
import { Finish } from './surfaceTypes';

// The ground model has a brass foot sunk slightly into the stone cap.
// Keep the whole brass assembly above that seam, including its underside.
// This runs once when the carried model enters the rigid batch.
export function liftRelic(geometry: BufferGeometry): void {
  const { position, color } = geometry.attributes;
  const points: number[] = [];
  const remap = new Int32Array(position.count).fill(-1);
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < .91 || color.getX(i) < 2 * color.getZ(i)) continue;
    remap[i] = points.length;
    points.push(i);
  }
  const faces: number[] = [];
  const source = geometry.index!;
  for (let i = 0; i < source.count; i += 3) {
    const a = remap[source.getX(i)], b = remap[source.getX(i + 1)], c = remap[source.getX(i + 2)];
    if (a >= 0 && b >= 0 && c >= 0) faces.push(a, b, c);
  }
  geometry.setIndex(faces);
  for (const [name, src] of Object.entries(geometry.attributes)) {
    if (!(src instanceof BufferAttribute)) throw new Error('Expected separate relic attributes');
    const attr = new BufferAttribute(src.array.slice(0, points.length * src.itemSize), src.itemSize, src.normalized);
    for (let i = 0; i < points.length; i++) attr.copyAt(i, src, points[i]);
    if (name === 'finish') attr.array.fill(Finish.gold);
    geometry.setAttribute(name, attr);
  }
  geometry.translate(0, -.92, 0);
}

const elbow = new Vector3(), palm = new Vector3(), forearm = new Vector3();
const support = new Vector3(.46, .52, .72).normalize();
const turn = new Quaternion();
const pivot = new Matrix4(), sample = new Matrix4();

/** The rider already holds the reins out in front. The friar keeps the
 * staff in his right hand and bends the other elbow to support the base. */
export function supportRelic(
  atlas: PoseAtlas, slot: number, rig: AnimationFrames, mounted: boolean, out: Matrix4,
): Matrix4 {
  const hand = rig.sockets![mounted ? 'hand' : 'left'];
  // Centre of each sculpted palm relative to its wrist in bind space.
  palm.set(hand[13] + (mounted ? -.078 : .082), hand[14] - .027, hand[15])
    .applyMatrix4(atlas.joint(slot, hand[0], sample));
  if (!mounted) {
    const joint = hand[0] - 1;
    elbow.set(.467, 1.343, 0).applyMatrix4(atlas.joint(slot, joint, sample));
    turn.setFromUnitVectors(forearm.subVectors(palm, elbow).normalize(), support);
    pivot.makeRotationFromQuaternion(turn);
    pivot.setPosition(forearm.copy(elbow).applyMatrix4(pivot).negate().add(elbow));
    atlas.transformJoint(slot, joint, pivot);
    atlas.transformJoint(slot, hand[0], pivot);
    palm.applyMatrix4(pivot);
  }
  return out.makeScale(.75, .75, .75).setPosition(palm.x, palm.y + .038, palm.z);
}
