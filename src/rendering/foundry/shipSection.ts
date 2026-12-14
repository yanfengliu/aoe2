import { Euler, type Matrix4, Vector3 } from 'three';
import { sampleWaves, type WaveClock } from '../voxel/seaState';
import type { ArtworkId } from './artwork';

// Packed model units measured at the broad part of the hull, before
// instance scaling. The sloop's long bowsprit puts its hull aft of centre.
// Exclude projecting oars, spars and the narrow rudder from the beam.
const sloop = { draft: 0.237, halfBeam: 0.55, bow: 1.126, stern: -1.552 };

const sections: Partial<Record<ArtworkId, typeof sloop>> = {
  fishingBoat: { draft: 0.402, halfBeam: 0.527, bow: 1.365, stern: -1.102 },
  longship: { draft: 0.137, halfBeam: 0.535, bow: 1.339, stern: -1.395 },
  dragonBoat: { draft: 0.197, halfBeam: 0.419, bow: 2.04, stern: -2.29 },
  trireme: { draft: 1.144, halfBeam: 2.55, bow: 18.05, stern: -16.51 },
  ferry: { draft: 0.143, halfBeam: 0.756, bow: 1.777, stern: -1.923 },
  turtleBoat: { ...sloop, halfBeam: 0.674 },
};

export function shipSection(key: ArtworkId) {
  return sections[key] ?? sloop;
}

// Fit a water plane to the actual hull, not the bowsprit or oars. A
// symmetric stencil averages out short chop. Limiting the displacement
// at the corners protects the freeboard of narrow, shallow-draft craft.
const attitude = new Euler(0, 0, 0, 'YXZ');
const waterline = new Vector3();

export const maxHullRise = .052;

export function floatHull(
  out: Matrix4, clock: WaveClock, key: ArtworkId,
  x: number, y: number, z: number, yaw: number, size: number, height: number,
): void {
  const { bow, stern, halfBeam, draft } = shipSection(key);
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const middle = (bow + stern) * .5 * size;
  const cx = x + middle * s, cz = z + middle * c;
  const span = (bow - stern) * size * .5;
  const beam = halfBeam * size;
  const a = span * .78, b = beam * .87;
  const along = (r: number) => sampleWaves(clock, cx + r * s, cz + r * c).height;
  const across = (r: number) => sampleWaves(clock, cx + r * c, cz - r * s).height;
  const fore = along(a), aft = along(-a);
  const right = across(b), left = across(-b);
  const rise = (fore + aft + right + left + 2 * along(0)) / 6;
  const pitch = (fore - aft) / (2 * a);
  const roll = (right - left) / (2 * b);
  const reach = Math.abs(rise) + span * Math.abs(pitch) + beam * Math.abs(roll);
  const limit = Math.min(maxHullRise, draft * height * .51);
  const response = .84 / Math.hypot(1, .84 * reach / limit);
  attitude.set(-pitch * response, yaw, roll * response);
  out.makeRotationFromEuler(attitude).scale(waterline.set(size, height, size));
  waterline.set(0, draft, middle / size).applyMatrix4(out);
  out.setPosition(cx - waterline.x, y + rise * response - waterline.y, cz - waterline.z);
}
