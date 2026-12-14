import { Matrix4, Vector3 } from 'three';
import type { Rider, Saddle } from './decodeArtwork';
import type { PoseAtlas } from './poseAtlas';
import type { unitFit } from './modelShape';

const local = new Matrix4(),
  frame = new Matrix4(),
  shift = new Matrix4();
const goal = new Vector3(),
  start = new Vector3();
const contact = ['left', 'right'] as const;
const left = new Vector3(),
  right = new Vector3(),
  next = new Vector3();

// The same phase drives the rider in PoseAtlas. Move the midpoint and
// aim the shared joint's X axis from the right palm to the left palm.
// The bit stays on the head, and the intervening rings blend both joints.
function holdReins(atlas: PoseAtlas, slot: number, seat: Saddle, rider: Rider, step: number) {
  const { grips } = rider;
  const time = (step - Math.floor(step)) * (grips.length / 6);
  const tick = Math.floor(time);
  const a = tick * 6,
    b = (a + 6) % grips.length;
  const t = time - tick;
  right.fromArray(grips, a).lerp(next.fromArray(grips, b), t).applyMatrix4(local);
  left
    .fromArray(grips, a + 3)
    .lerp(next.fromArray(grips, b + 3), t)
    .applyMatrix4(local);
  const joint = seat.reins[0];
  start.fromArray(seat.reins, 1).applyMatrix4(frame);
  goal.copy(left).lerp(right, 0.5).sub(start);
  atlas.offsetJoint(slot, joint, goal);
  atlas.setJointXAxis(slot, joint, left.sub(right).multiplyScalar(0.5 / seat.halfSpan));
}

// Pull the rider, both irons and reins along with the actual spine.
// The lean pivots about the seat. Moving the three terminal joints
// also bends the leather leading up to them, with no extra draws.
export function fitSaddle(
  atlas: PoseAtlas,
  slot: number,
  seat: Saddle,
  rider: Rider,
  fit: ReturnType<typeof unitFit>,
  strike: number,
  step = 0,
): Matrix4 {
  const { sx, sy, sz, saddle } = fit;
  atlas.joint(slot, seat.joint, frame);
  local
    .makeRotationX(-0.171 * strike)
    .scale(goal.set(sx / saddle, sy / saddle, sz / saddle))
    .setPosition(seat.center[0], seat.center[1], seat.center[2])
    .multiply(shift.makeTranslation(-rider.center[0], -rider.center[1], -rider.center[2]))
    .premultiply(frame);
  for (const key of contact) {
    const source = seat[key];
    start.fromArray(source, 1).applyMatrix4(frame);
    goal.fromArray(rider[key]).applyMatrix4(local).sub(start);
    atlas.offsetJoint(slot, source[0], goal);
  }
  holdReins(atlas, slot, seat, rider, step);
  return local;
}
