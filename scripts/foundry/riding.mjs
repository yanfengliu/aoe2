import { Matrix4, Vector3 } from 'three';
import { inflateSync } from 'node:zlib';

// In the seated clip only the torso and arms breathe. The leg pose is
// fixed, but the boot leather, sole profile and ankle origin differ per
// character. Measure the actual outsole at the ball of each foot.
export function ridingFit(geometry, bones, rig) {
  const { position, joints } = geometry.attributes;
  const lift = -geometry.boundingBox.min.y;
  const frame = inflateSync(Buffer.from(rig.ride, 'base64'));
  function jointAt(start) {
    const v = Array.from({ length: 12 }, (_, k) => frame.readInt16LE((start + k) * 2) / 4096);
    return new Matrix4().set(...v, 0, 0, 0, 1);
  }
  const skin = bones.map((_, i) => jointAt(12 * i));
  const round = (p) => p.toArray().map((x) => +x.toFixed(5));
  function pivot(name) {
    const i = bones.findIndex((b) => b.name === name);
    const p = bones[i].getWorldPosition(new Vector3());
    p.y += lift;
    return p.applyMatrix4(skin[i]);
  }
  function tread(side) {
    const id = bones.findIndex((b) => b.name === side + 'Foot');
    const ankle = bones[id].getWorldPosition(new Vector3());
    const p = new Vector3(),
      q = new Vector3(),
      at = new Vector3();
    let count = 0;
    for (let i = 0; i < position.count; i++) {
      if (joints.getX(i) !== id) continue;
      p.fromBufferAttribute(position, i);
      const z = p.z - ankle.z;
      if (z < 0.079 || z > 0.129 || p.y > 0.002) continue;
      p.y += lift;
      q.copy(p).applyMatrix4(skin[joints.getY(i)]);
      at.add(p.applyMatrix4(skin[id]).lerp(q, joints.getZ(i)));
      count++;
    }
    if (!count) throw Error('Missing outsole at ' + side + ' stirrup');
    return round(at.multiplyScalar(1 / count));
  }
  // Sample the palm contacts from the same packed ride clip as the player.
  // A point transformed by interpolated affine rows follows exactly the
  // interpolation of its two sampled positions.
  const grips = [];
  const jointsPerFrame = bones.length * 12;
  const hands = ['hand', 'left'].map((socket, i) => {
    const anchor = rig.sockets[socket];
    const p = new Vector3().fromArray(anchor, 13);
    p.x += i ? 0.077 : -0.077;
    p.y -= 0.018;
    p.z += 0.004;
    return [anchor[0], p];
  });
  for (let offset = 0; offset < frame.length / 2; offset += jointsPerFrame) {
    for (const [joint, p] of hands) {
      const start = offset + joint * 12;
      grips.push(...round(p.clone().applyMatrix4(jointAt(start))));
    }
  }
  const reins = new Vector3().fromArray(grips, 0).lerp(new Vector3().fromArray(grips, 3), 0.5);
  // The saddle cushion meets the underside of the seated pelvis.
  const seat = pivot('Hips');
  seat.y -= 0.112;
  return { center: round(seat), left: tread('Left'), right: tread('Right'), reins: round(reins), grips };
}
