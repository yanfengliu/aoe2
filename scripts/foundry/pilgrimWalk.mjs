import { Vector3, Quaternion } from 'three';
import { hang } from './habitMotion.mjs';

const { sin, cos, PI, min, max } = Math;
// Match the lower envelope of the sandal in each source pose, before
// quantization and the game's final correction of the blended soles.
function soles(geometry, bones, bind) {
  const { position: p, joints: j } = geometry.attributes;
  const sole = [];
  const path = geometry.index.array;
  for (const i of new Set(path.subarray(geometry.userData.detailStart))) {
    const h = p.getY(i) - geometry.boundingBox.min.y;
    if (h >= 0.04) continue;
    const a = j.getX(i),
      b = j.getY(i);
    const v = new Vector3(p.getX(i), h, p.getZ(i));
    sole.push([bones[a], bones[b], v.clone().applyMatrix4(bind[a]), v.applyMatrix4(bind[b]), j.getZ(i)]);
  }
  const q = new Vector3();
  return () => {
    let low = Infinity;
    for (const [a, b, u, v, w] of sole) {
      const y = q.copy(u).applyMatrix4(a.matrixWorld).y;
      low = min(low, y + w * (q.copy(v).applyMatrix4(b.matrixWorld).y - y));
    }
    return low;
  };
}
// Orient the arm in the actor frame. The staff pivots in the palm. Its tip
// can trail the step without driving the wrist back through the sleeve.
function direct(root, from, to, x, y, z) {
  const joint = root.getObjectByName(from),
    end = root.getObjectByName(to);
  const delta = end.getWorldPosition(new Vector3()).sub(joint.getWorldPosition(new Vector3())).normalize();
  const rotation = new Quaternion().setFromUnitVectors(delta, new Vector3(x, y, z).normalize());
  const parent = joint.parent.getWorldQuaternion(new Quaternion());
  const world = joint.getWorldQuaternion(new Quaternion()).premultiply(rotation);
  joint.quaternion.copy(parent.invert().multiply(world));
  joint.updateMatrixWorld(true);
}

// Analytic two-link reach, with the palm pointing along the forearm.
// Let the elbow bend behind the sleeve while the grip travels forward.
function carry(root, target) {
  const pos = (n) => root.getObjectByName(n).getWorldPosition(new Vector3());
  const shoulder = pos('RightArm'),
    elbow = pos('RightForeArm'),
    wrist = pos('RightHand');
  const upper = shoulder.distanceTo(elbow);
  const lower = elbow.distanceTo(wrist) + wrist.distanceTo(pos('PilgrimRod'));
  const d = target.clone().sub(shoulder);
  const r = min(upper + lower - 0.0001, d.length());
  const axis = d.normalize();
  const along = (r * r + upper * upper - lower * lower) / (2 * r);
  const side = new Vector3(-0.5, -0.75, -1.5);
  side.addScaledVector(axis, -axis.dot(side)).normalize();
  const arm = axis
    .clone()
    .multiplyScalar(along)
    .addScaledVector(side, Math.sqrt(max(0, upper * upper - along * along)));
  const forearm = axis.multiplyScalar(r).sub(arm);
  direct(root, 'RightArm', 'RightForeArm', ...arm.toArray());
  direct(root, 'RightForeArm', 'RightHand', ...forearm.toArray());
  direct(root, 'RightHand', 'PilgrimRod', ...forearm.toArray());
}

export function procession(geometry, bones, bind) {
  const floor = soles(geometry, bones, bind);
  const rod = bones.at(-1);
  const pose = (walking, active) => (root, t) => {
    root.updateMatrixWorld(true);
    const beat = 2 * PI * t;
    const reach = active ? 0.5 - 0.5 * cos(beat) : 0;
    // A third of a cycle in contact, moving at the measured stride
    // in stride.ts. Then sweep forward on a shallow arc.
    const u = (t + 0.75) % 1,
      drift = max(0, (u - 1 / 3) * 1.5);
    const ease = drift * drift * (3 - 2 * drift);
    const z = walking ? 0.245 - 1.284 * min(1 / 3, u) + (1.284 / 3) * ease : 0.087;
    const grip = walking ? 0.249 + 0.091 * cos(beat - 1.04) : 0.247 + 0.009 * cos(beat) + 0.056 * reach;
    const tilt = Math.asin((grip - z - 0.013) / 0.93);
    const c = cos(tilt),
      s = sin(tilt);
    const drop = max(0.93 * c - 0.013 * s, 0.927 * c + 0.002 * s);
    const lift = walking ? 0.088 * sin(PI * drift) ** 2 : 0.146 * reach;
    carry(root, new Vector3(-0.361, floor() + drop + lift + 0.001, grip));
    hang(rod, tilt, 0, 0);
    if (active) {
      direct(root, 'LeftArm', 'LeftForeArm', 0.35, -0.86, 0.04 + 0.692 * reach);
      direct(root, 'LeftForeArm', 'LeftHand', -0.18, -0.82 + reach * 1.56, 0.428 + reach * 0.58);
    }
  };
  return { idle: pose(false, false), walk: pose(true, false), blessing: pose(false, true) };
}
