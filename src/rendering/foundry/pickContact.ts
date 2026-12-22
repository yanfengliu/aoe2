import { Matrix4, Vector3 } from 'three';
import { METRE } from './worldScale';
import { FORWARD_SCALE } from './stride';

// A standing worker is scaled differently across the shoulders and
// along the stride. Keep the physical tool in metres and fit the
// contact to world space, the same axes used by the stance probes.
const across = METRE * 1.13,
  forward = METRE * FORWARD_SCALE;
const point = 0.934,
  tooth = 0.336;
export const leadingHand = 0.235;

// Tile offsets from the feet at impact. Each pair is right / left handed.
const high = [
  { hand: -0.082, height: 0.193, length: 0.404 },
  { hand: 0.066, height: 0.122, length: 0.42 },
];

const low = [
  { hand: -0.094, height: 0.105, length: 0.345 },
  { hand: 0.072, height: 0.085, length: 0.39 },
];

export function pickContact(left: boolean, lower: boolean) {
  return (lower ? low : high)[left ? 1 : 0]!;
}

const front = new Vector3(),
  raised = new Vector3();
const lateral = new Vector3(),
  shaft = new Vector3(),
  blade = new Vector3();

function handle(yaw: number, pitch: number) {
  const u = Math.sin(yaw),
    v = Math.cos(yaw);
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  lateral.set(v, 0, -u);
  shaft.set(c * u, s, c * v);
  blade.set(s * u, -c, s * v);
}

// The pick is authored up local Y with the tooth along +Z. Back the
// leading palm away from its point of contact, then draw the handle
// to one side of the belt on the return. Lift is zero at impact.
export function placePick(left: boolean, low: boolean, lift: number, out: Matrix4): void {
  const side = left ? 1 : -1;
  const yaw = side * (left ? 0.225 : 0.275);
  const down = left ? (low ? -0.23 : -0.15) : low ? -0.46 : -0.08;
  const touch = pickContact(left, low);
  handle(yaw, down);
  front.set(touch.hand / across, touch.height / METRE, touch.length / forward);
  front.addScaledVector(shaft, leadingHand - point).addScaledVector(blade, -tooth);
  raised.set(side * 0.084, left ? 1.19 : 1.31, left ? 0.448 : 0.42);
  front.lerp(raised, lift);
  const bow = lift * (1 - lift);
  front.x += side * 0.45 * bow;
  front.y -= 0.06 * bow;
  front.z -= 0.28 * bow;
  handle(yaw, down + (1.18 - down) * lift);
  out.makeBasis(lateral, shaft, blade).setPosition(front.addScaledVector(shaft, -leadingHand));
}

// Reuse the exact same trajectory for all four hand and shelf pairs.
// The eye of the pick and the lower part of the arc can hit the ledge
// even when the point at impact is exactly on the face.
const head = new Matrix4();
function probe(left: boolean, low: boolean, lift: number, y = point, z = tooth) {
  placePick(left, low, lift, head);
  const v = new Vector3(0, y, z).applyMatrix4(head);
  return { hand: v.x * across, height: v.y * METRE, length: v.z * forward };
}

const strokes = [false, true].map((left) =>
  [false, true].map((low) => [
    probe(left, low, 0.085),
    probe(left, low, 0.25),
    probe(left, low, 0.55),
    probe(left, low, 0, 0.867, 0.033),
  ]),
);

export function pickChecks(left: boolean, low: boolean) {
  return strokes[+left]![+low]!;
}
