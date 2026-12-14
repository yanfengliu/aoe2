import { Matrix4, Vector3 } from 'three';
import type { PackedArtwork } from './decodeArtwork';

// One centre in the studio model, shared by the fixed axle, the live
// rotor and every setup illustration. Positive Z faces out of the door.
export const windshaft = { height: 2.58, front: 1.106 } as const;
const centre = new Vector3();
const scale = new Vector3();
const spin = new Matrix4();

// Static models are packed horizontally about the middle of their
// bounds, with Y at the base. Recover the shaft and rotor centre from
// the original two frames, including the unbalanced rear braces.
export function setWindmillRotor(
  target: Matrix4,
  mill: Matrix4,
  angle: number,
  tower: PackedArtwork,
  sails: PackedArtwork,
) {
  const lower = tower.origin,
    size = tower.size;
  centre
    .set(-lower[0] - size[0] / 2, windshaft.height - lower[1], windshaft.front - lower[2] - size[2] / 2)
    .applyMatrix4(mill);
  scale.setFromMatrixScale(mill);
  // A tall regional roof must not let the tips sweep across the
  // shared boundary between neighbouring mills. Match the horizontal
  // span used by buildingScale and keep the same limit in the picker.
  const width = Math.max(size[0], size[2]) * scale.x;
  const radiusScale = Math.min(scale.x, scale.y, scale.z, width / sails.size[0]);
  target
    .extractRotation(mill)
    .setPosition(centre)
    .multiply(spin.makeRotationZ(angle))
    .scale(scale.setScalar(radiusScale));
  const origin = sails.origin,
    span = sails.size;
  target.multiply(spin.makeTranslation(origin[0] + span[0] / 2, origin[1], origin[2] + span[2] / 2));
}
