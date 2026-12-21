import type { ArtworkId } from './artwork';

// The standing people and working horses are authored in metres.
// Use a shared ruler for props and ground contacts. The map still
// measures travel, placement and selection centres in tiles.
export const METRE = 0.34;
export const HORSE_SCALE = METRE * 1.118;

// Ground clearance for a rig rolled on its side. Share it between the
// visual pose and the projected top used by selection feedback.
export const FLANK_RISE = METRE * 0.282;

// World-space height of the rib cage on the standing model. Keep that
// point over the resource as the animal rolls from its feet onto its side.
export function flankPivot(key: ArtworkId): number {
  return key === 'sheep' ? .22 : key === 'boar' ? .245 : key === 'deer' ? .295 : 0;
}
