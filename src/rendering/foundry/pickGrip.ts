import { Matrix4, Quaternion, Vector3 } from 'three';
import type { AnimationFrames } from './decodeArtwork';
import type { PoseAtlas } from './poseAtlas';
import { leadingHand, placePick } from './pickContact';

const turn = new Quaternion();
const change = new Matrix4(),
  source = new Matrix4();
const x = new Vector3(),
  y = new Vector3(),
  z = new Vector3();
const prior = new Vector3(),
  after = new Vector3();

// Keep the sampled twist and rotate each link about its proximal joint.
// The upper arm follows the moving shoulder. Place the forearm at the
// solved elbow, even when the original action clip has the other arm down.
function aim(
  atlas: PoseAtlas,
  slot: number,
  index: number,
  a: Vector3,
  b: Vector3,
  start: Vector3,
  end: Vector3,
): void {
  atlas.joint(slot, index, source);
  // A linear walk / work blend can shorten the basis, especially when
  // the hand travels in opposite directions. Restore an orthogonal frame
  // before imposing the new axis so each limb keeps its bind length.
  x.setFromMatrixColumn(source, 0).normalize();
  y.setFromMatrixColumn(source, 1);
  z.crossVectors(x, y).normalize();
  source.makeBasis(x, y.crossVectors(z, x), z);
  prior.subVectors(b, a).transformDirection(source);
  after.subVectors(end, start).normalize();
  change.makeRotationFromQuaternion(turn.setFromUnitVectors(prior, after)).multiply(source);
  prior.copy(a).applyMatrix4(change);
  change.setPosition(after.subVectors(start, prior));
  atlas.setJoint(slot, index, change);
}

const origin = new Vector3(),
  hinge = new Vector3(),
  palm = new Vector3();
const shoulder = new Vector3(),
  elbow = new Vector3(),
  axis = new Vector3();

function grip(atlas: PoseAtlas, slot: number, rig: AnimationFrames, short: boolean, side: number, goal: Vector3) {
  // Joint centres in the two bind poses, in metres. Each wrist follows
  // its elbow and upper arm in the packed rigs. The palms are asymmetric.
  const socket = rig.sockets![side > 0 ? 'left' : 'hand'];
  const wrist = socket[0];
  origin.set(side * (short ? 0.1888 : 0.2127), socket[14], socket[15]);
  hinge.set(side * (short ? 0.432 : 0.4677), socket[14], socket[15]);
  const reach = short ? 0.062 : side > 0 ? 0.088 : 0.071;
  palm.set(socket[13] + side * reach, socket[14] - (short ? 0.015 : side > 0 ? 0.029 : 0.016), socket[15] + 0.006);
  shoulder.copy(origin).applyMatrix4(atlas.joint(slot, wrist - 2, source));
  axis.subVectors(goal, shoulder);
  const distance = Math.max(0.0001, axis.length());
  axis.multiplyScalar(1 / distance);
  const arm = hinge.distanceToSquared(origin);
  const along = 0.5 * (distance + (arm - hinge.distanceToSquared(palm)) / distance);
  const bend = Math.sqrt(Math.max(0, arm - along * along));
  // Bend out and down, on the same side throughout recovery and strike.
  elbow.set(0.86 * side, -0.76, -0.73);
  elbow.addScaledVector(axis, -elbow.dot(axis)).setLength(bend).add(shoulder).addScaledVector(axis, along);
  aim(atlas, slot, wrist - 2, origin, hinge, shoulder, elbow);
  aim(atlas, slot, wrist - 1, hinge, palm, elbow, goal);
  // Lock the wrist to its forearm. This also carries the hand socket.
  atlas.setJoint(slot, wrist, change);
}

const spine = new Matrix4(),
  twist = new Matrix4(),
  waist = new Vector3();
const front = new Vector3(),
  rear = new Vector3();

// Return more slowly than the downstroke, in phase with the shoulders.
// Each arm solves from the same handle, with the hands sliding closer
// together on the way down. Neither wrist drives the other.
export function swingPick(
  atlas: PoseAtlas,
  slot: number,
  rig: AnimationFrames,
  left: boolean,
  low: boolean,
  cycle: number,
  out: Matrix4,
  moving = 0,
): Matrix4 {
  const phase = 2 * Math.PI * cycle;
  const stroke = 0.5 - 0.5 * Math.cos(phase - 0.49 * (1 - Math.cos(phase)));
  const lift = stroke + (0.69 - stroke) * moving;
  placePick(left, low, lift, out);
  out.elements[14] += 0.12 * moving * (1 - moving);
  front.set(0, leadingHand, 0).applyMatrix4(out);
  rear.set(0, leadingHand - 0.148 - 0.046 * lift, 0).applyMatrix4(out);
  const side = left ? 1 : -1;
  // Shift the chest and both shoulders together. The waist is sampled in
  // the live pose. Legs, apron and boots keep their existing ground contact.
  const planted = 1 - moving;
  const tuck = (0.122 - 0.199 * lift) * planted;
  const wind = 0.095 * (2 * lift - 1) * side * planted;
  waist.set(0, left ? 0.84 : 1.015, 0).applyMatrix4(atlas.joint(slot, 1, source));
  spine.makeRotationX(tuck).multiply(twist.makeRotationY(wind));
  prior.copy(waist).applyMatrix4(spine);
  spine.setPosition(waist.sub(prior));
  for (let i = 1; i <= 13; i++) atlas.transformJoint(slot, i, spine);
  grip(atlas, slot, rig, left, side, front);
  grip(atlas, slot, rig, left, -side, rear);
  return out;
}

const dropped = new Matrix4();

/** The tool is gone at impact. Start the fall in the last two-handed pose. */
export function releasePick(
  atlas: PoseAtlas, slot: number, rig: AnimationFrames, left: boolean,
  low: boolean, cycle: number, moving: number, weight: number,
): void {
  atlas.blendCorrection(slot, weight, () => swingPick(atlas, slot, rig, left, low, cycle, dropped, moving));
}
