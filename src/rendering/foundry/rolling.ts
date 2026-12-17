import { HORSE_SCALE } from './worldScale';
import type { Matrix4 } from 'three';
import { artwork, type ArtworkId } from './artwork';
import type { UnitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';

const deckSetback = 1.188;
// Keep the pennant readable at the same size on a cart, a ship or a siege engine.
export const standardScale = 0.553;
type DrawnVehicle = 'cart' | 'warWagon';

export function horseDrawn(key: ArtworkId): key is DrawnVehicle {
  return key === 'cart' || key === 'warWagon';
}

// The contact line between the shafts and harness lies 2.105 m ahead
// of the cart bed origin. Balance the complete team about its map point.
// The flag and shafts bias the packed center. The axle midpoint always
// gives the true deck center, including on the setup illustration.
export function cartLayout(key: DrawnVehicle = 'cart') {
  const [rear, front] = artwork[key].axles!;
  return {
    across: -rear.x,
    along: -deckSetback - (rear.z + front.z) / 2,
    lead: 2.105 - deckSetback,
  };
}

// Seat the elite standard in the roof frame. The rigid pennant is
// packed about its whole cloth, so its pole is forward of its centre.
export function wagonPennant(scale: number) {
  const { across, along } = cartLayout('warWagon');
  const behind = (deckSetback - 0.395) * scale + 0.2475 * standardScale;
  return { x: -across, y: 1.664, z: -along - behind / scale, behind };
}

export function setStandard(out: Matrix4, body: Matrix4, key: ArtworkId, sx: number, sy: number, sz: number) {
  out.makeScale(standardScale / sx, standardScale / sy, standardScale / sz);
  if (key === 'warWagon') {
    const mast = wagonPennant(sx);
    out.setPosition(mast.x, mast.y, mast.z);
  } else out.setPosition(0, artwork[key].size[1] * .435, 0);
  out.premultiply(body);
}

export function cartOffsets(key: DrawnVehicle, yaw: number, scale: number) {
  const { across, along, lead } = cartLayout(key);
  const c = Math.cos(yaw) * scale,
    s = Math.sin(yaw) * scale;
  return { cartX: c * across + s * along, cartZ: c * along - s * across, horseX: s * lead, horseZ: c * lead };
}

export function vehicleScale(key: ArtworkId, profile: UnitVisualProfile) {
  if (horseDrawn(key)) return HORSE_SCALE;
  const size = profile.role === 'ship' ? 1.48 : 1.25;
  const [w, , d] = artwork[key].size;
  return (size + profile.tier * 0.065) / Math.max(w, d);
}

// Half the distance between the two treads in scripts/foundry/axles.mjs.
export function halfTrack(pair: 'highAxle' | 'lowAxle' | 'cartAxle') {
  return pair === 'highAxle' ? .72 : pair === 'lowAxle' ? .6136 : .539;
}

export function axleModel(key: ArtworkId, index: number) {
  if (key !== 'catapult') return 'cartAxle';
  return index === 0 ? 'highAxle' : 'lowAxle';
}

// The two wheel diameters are 72 and 44 cm. The motion phase wraps
// after a common distance, so both axles complete whole turns.
export function axleTurns(key: ArtworkId) {
  return key === 'highAxle' ? 11 : key === 'lowAxle' ? 18 : 1;
}

export function wheelTravel(key: ArtworkId, profile: UnitVisualProfile) {
  const axle = axleModel(key, 0);
  const diameter = artwork[axle].size[1];
  return Math.PI * diameter * axleTurns(axle) * vehicleScale(key, profile);
}

// The packed axle rests on its bounding box. Turn about the horizontal
// center line in the vehicle's frame, with +Z as forward. Undo the
// vertical exaggeration of promoted units to keep both wheels round.
export function rollAxle(
  out: Matrix4,
  body: Matrix4,
  key: ArtworkId,
  { x, z }: { x: number; z: number },
  phase: number,
  aspect: number,
) {
  const r = artwork[key].size[1] * 0.5;
  const angle = phase * axleTurns(key);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  out.set(1, 0, 0, x, 0, aspect * c, -aspect * s, aspect * r * (1 - c), 0, s, c, z - r * s, 0, 0, 0, 1);
  return out.premultiply(body);
}
