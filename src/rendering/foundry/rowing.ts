import type { Matrix4 } from 'three';
import { artwork } from './artwork';

// Static artwork is centred in X/Z and grounded in Y at decode. Restore
// both local pivots so the four oars on each side always meet the shields.
const hull = artwork.longship;
const bank = artwork.oarBank;
const reach = bank.origin[0] + bank.size[0] / 2;
const height = bank.origin[1];
const railY = 0.44 - hull.origin[1];
const railZ = bank.origin[2] + bank.size[2] / 2 - hull.origin[2] - hull.size[2] / 2;

/** In the hull frame, +Z points forward. Only the shafts sweep, so keep
 * the Z column along the rail. Turning the entire bank would wrench the
 * two end oars off their pivots. Two strokes per distance-driven cycle. */
export function setOarMatrix(out: Matrix4, ship: Matrix4, side: number, gait: number, moving: number) {
  const stroke = 2 * gait;
  const sweep = moving * 0.39 * Math.sin(stroke) - (1 - moving) * 0.174;
  const elevation = moving * (0.226 * Math.cos(stroke) - 0.251) - (1 - moving) * 0.28;
  const x = side * Math.cos(sweep), z = Math.sin(sweep);
  const up = Math.sin(elevation), across = Math.cos(elevation);
  const offset = reach * across - height * up;
  out.set(
    x * across, -x * up, 0, side * 0.52 + x * offset,
    up, across, 0, railY + reach * up + height * across,
    z * across, -z * up, side, railZ + z * offset,
    0, 0, 0, 1,
  );
  return out.premultiply(ship);
}
