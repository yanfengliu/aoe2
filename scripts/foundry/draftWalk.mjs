import { Matrix4, Vector3, Quaternion } from 'three';

// The donor's four-beat walk covers 0.52 m. Let the dray cover half
// a wheel per step cycle, with the same footfall order and timing.
// Move each hoof as one rigid part. Distribute the extra reach up the
// leg and realign each segment between its two moving endpoints.
export function lengthenStep(bones) {
  const joints = new Map(bones.map((b) => [b.name, b]));
  const ratio = (Math.PI * 0.304) / 0.52;
  for (const side of ['Left', 'Right']) {
    for (const front of [true, false]) {
      const limb = side + (front ? 'Front' : 'Hind');
      const names = front ? ['Foot', 'Leg', 'UpLeg'] : ['Foot', 'Hock', 'Leg', 'UpLeg'];
      const weights = front ? [1, 0.527, 0] : [1, 0.69, 0.238, 0];
      const links = names.map((name) => joints.get(limb + name).matrixWorld);
      const foot = links[0];
      const rest = front ? 0.455 : -0.597;
      const ankle = front ? 0.152 : 0.149;
      // Discount ankle rotation when finding the planted sole.
      const dz = (foot.elements[14] - foot.elements[6] * ankle - rest) * (ratio - 1);
      const dy = Math.max(0, foot.elements[13] - ankle) * 0.193;
      const from = links.map((m) => new Vector3().setFromMatrixPosition(m));
      const to = from.map((v, i) => v.clone().addScaledVector(new Vector3(0, dy, dz), weights[i]));
      foot.setPosition(to[0]);
      for (let i = 1; i < links.length; i++) {
        const a = from[i - 1].clone().sub(from[i]);
        const b = to[i - 1].clone().sub(to[i]);
        const rotation = new Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
        const m = new Matrix4().makeRotationFromQuaternion(rotation);
        const mid = from[i - 1].clone().lerp(from[i], 0.5).applyQuaternion(rotation);
        m.setPosition(to[i - 1].clone().lerp(to[i], 0.5).sub(mid));
        links[i].premultiply(m);
      }
    }
  }
}
