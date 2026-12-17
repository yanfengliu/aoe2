import type { Matrix4 } from 'three';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { TPS } from '../../game/simulation/prototypeScenario';
import { displayedRam } from '../displayedRam';
import { UNIT_ATTACK_ANIMATION_DURATION_MS } from '../voxel/aoeVoxelUnitAttackAnimation';
import { artwork } from './artwork';

type Part = 'ramLog' | 'ramSling';
const pivot = 1.29, length = .51;

// Decoding centres a rigid part in XZ and puts its lowest vertex at
// zero. Recover the authored pin before rotating about the crossbar.
function centre(key: Part) {
  const { origin, size } = artwork[key];
  return { x: origin[0] + size[0] / 2, y: origin[1], z: origin[2] + size[2] / 2 };
}
const log = centre('ramLog'), link = centre('ramSling');

// Start a rolling strike under the pins. The crew draws the head back
// while closing, then drives it forward. Both turns have zero velocity.
function drive(u: number): number {
  const t = u < .3 ? u / .3 : (u - .3) / .7;
  const ease = t * t * (3 - 2 * t);
  return u < .3 ? -.3 * ease : -.3 + 1.3 * ease;
}

// A parked ram starts on the hit. Carry the heavy head back
// through the plumb line, then let it settle without a second blow.
// Both hangers rotate about their upper pins. The beam stays level.
export function swingRam(
  out: Matrix4, body: Matrix4, view: ProjectedEntityView, phase: number, weight: number,
  put: (piece: Part, transform: Matrix4) => void,
): void {
  const t = Math.min(1, Math.max(0, (phase - .55) / .45));
  const roll = displayedRam(view)?.roll;
  const contact = roll?.impact !== undefined && roll.impact === view.attackAnimation?.tick
    ? Math.min(.6, (roll.end - roll.impact) * 1_000 / TPS / UNIT_ATTACK_ANIMATION_DURATION_MS) : 0;
  // When the last few inches of the approach are still on screen, the
  // log swings through them. Keep the original end of recovery.
  const elapsed = Math.max(0, (t - contact) / (1 - contact));
  const forward = t < contact ? drive(t / contact) : 1;
  const angle = .735 * weight * forward * Math.cos(2.72 * Math.PI * elapsed) * Math.exp(-3.4 * elapsed) * (1 - elapsed ** 2);
  const c = Math.cos(angle), s = Math.sin(angle);
  out.makeTranslation(log.x, pivot + log.y - length * c, log.z + length * s);
  put('ramLog', out.premultiply(body));
  for (const pin of [-.52, .52]) {
    out.makeRotationX(-angle).setPosition(link.x,
      pivot + c * link.y + s * link.z,
      pin + c * link.z - s * link.y);
    put('ramSling', out.premultiply(body));
  }
}
