import { Bone, Quaternion, Vector3, Euler } from 'three';

const { sin, cos, PI, max, min, atan2 } = Math;
export const wearsHabit = (last) => last.name === 'PilgrimRod' || last.name === 'Censer';

function pin(bones, parent, name, position) {
  const pivot = new Bone(),
    joint = bones.find((b) => b.name === parent);
  pivot.name = name;
  pivot.position.copy(joint.worldToLocal(position));
  pivot.quaternion.copy(joint.getWorldQuaternion(new Quaternion()).invert());
  joint.add(pivot);
  pivot.updateMatrixWorld(true);
  bones.push(pivot);
}

// The sculpted face is bound to the head. Omit the unused expression tracks
// from the original rig to make room for the skirt and the hand attachment.
export function habitBones(id, source) {
  const bones = source.filter((b) => !b.name.startsWith('Face_'));
  const riding = id === 'monk';
  if (!riding) {
    for (const side of ['Front', 'Rear']) {
      for (const sign of [-1, 1]) {
        const seam = side + (sign < 0 ? 'R' : 'L');
        pin(bones, 'Hips', seam, new Vector3(sign * 0.111, 0.904, side === 'Front' ? 0.129 : -0.126));
        pin(bones, seam, seam + 'Hem', new Vector3(sign * 0.113, 0.494, side === 'Front' ? 0.167 : -0.161));
      }
    }
  }
  const wrist = riding ? 'LeftHand' : 'RightHand';
  const grip = bones.find((b) => b.name === wrist).getWorldPosition(new Vector3());
  grip.x += riding ? 0.079 : -0.083;
  grip.y -= 0.027;
  pin(bones, wrist, riding ? 'Censer' : 'PilgrimRod', grip);
  return bones;
}

const v = new Vector3(),
  q = new Quaternion();
export function hang(b, x, y, z) {
  const local = q.setFromEuler(new Euler(x, y, z, 'YXZ'));
  b.parent.getWorldQuaternion(b.quaternion).invert().multiply(local);
  b.updateMatrixWorld(true);
}
// Follow the leading knee and trailing ankle separately on each side.
// Bake the motion into the same samples as the hand, feet and back.
export function swingHabit(bones, t, walking) {
  const hand = bones.at(-1),
    phase = 2 * PI * t;
  if (hand.name === 'Censer') {
    hang(hand, 0.167 + 0.067 * sin(phase), -0.124, 0.153 + 0.048 * cos(phase));
    return;
  }
  // A rising heel moves back before it descends. Allow it to lift the
  // neighboring rear pleat as well, so the foot cannot pierce the fold.
  const stepBack = max(
    ...['Left', 'Right'].map((side) => -bones.find((b) => b.name === side + 'Foot').getWorldPosition(new Vector3()).z),
  );
  for (const side of ['Left', 'Right']) {
    const pos = (name) => bones.find((b) => b.name === side + name).getWorldPosition(new Vector3());
    const knee = pos('Leg'),
      foot = pos('Foot');
    const sign = side === 'Left' ? 1 : -1;
    const front = bones.find((b) => b.name === 'Front' + side[0]);
    const back = bones.find((b) => b.name === 'Rear' + side[0]);
    const ripple = walking ? 0.017 * sin(2 * phase + sign) : 0.007 * sin(phase + 0.36 * sign);
    for (const panel of [front, back]) {
      const s = panel === front ? 1 : -1;
      const pivot = panel.getWorldPosition(v);
      const push = max(0, (knee.z - pivot.z) * s + 0.102);
      const heel = max(-foot.z, stepBack * 0.603);
      const backSweep = atan2(max(0, heel + pivot.z + 0.131), max(0.51, pivot.y - foot.y));
      const bend = max(atan2(push, max(0.28, pivot.y - knee.y)) * 0.92, s < 0 ? 0.69 * backSweep : 0);
      hang(panel, -s * (bend + 0.019) + ripple, 0.009 * sign, sign * 0.009);
      const hem = bones.find((b) => b.name === panel.name + 'Hem');
      const hinge = hem.getWorldPosition(v);
      const toe = max(0.198, foot.z + 0.125);
      const fore = atan2(toe - hinge.z, 0.382);
      const rear = atan2(max(0.215, heel + 0.158) + hinge.z, max(0.149, hinge.y - foot.y - 0.018));
      const spread = s > 0 ? -0.793 * fore - 0.207 * bend : rear;
      hang(hem, spread + ripple * 1.47, -sign * 0.018, sign * 0.027);
    }
  }
}
