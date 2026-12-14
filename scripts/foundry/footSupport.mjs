import { Buffer } from 'node:buffer';
import { inflateSync } from 'node:zlib';

// One set of support points serves both meshes. A walking or working pose
// is a convex blend of these keyframes. A vertex beaten by the SAME point
// in every frame cannot be lowest between them, even as weight transfers.
export function footSupport(geometry, rig) {
  const { position, joints } = geometry.attributes;
  const ground = geometry.boundingBox.min.y;
  const poses = [rig.idle, rig.walk, rig.action, rig.mine, rig.harvest]
    .filter(Boolean)
    .map((clip) => inflateSync(Buffer.from(clip, 'base64')));
  const candidates = new Set();
  const path = geometry.index.array;
  for (let i = geometry.userData.detailStart; i < path.length; i++) {
    const v = path[i];
    if (position.getY(v) - ground < 0.04) candidates.add(v);
  }
  const lower = [];
  const points = new Set();
  const stride = rig.joints * 24;
  const ordered = [...candidates].sort((a, b) => position.getY(a) - position.getY(b));
  for (const i of ordered) {
    const x = position.getX(i),
      y = position.getY(i) - ground,
      z = position.getZ(i);
    const a = 24 * joints.getX(i) + 8,
      b = 24 * joints.getY(i) + 8;
    const w = Math.round(joints.getZ(i) * 255) / 255;
    const heights = [];
    for (const clip of poses) {
      const at = (offset) =>
        x * clip.readInt16LE(offset) +
        y * clip.readInt16LE(offset + 2) +
        z * clip.readInt16LE(offset + 4) +
        clip.readInt16LE(offset + 6);
      for (let j = 0; j < clip.length; j += stride) {
        heights.push((1 - w) * at(j + a) + w * at(j + b));
      }
    }
    if (lower.some((row) => row.every((v, k) => v <= heights[k]))) continue;
    lower.push(heights);
    points.add(i);
  }
  return points;
}
