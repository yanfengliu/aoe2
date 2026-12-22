// The models are authored in metres. Only the rigid toe vertices in the
// first centimetre above the bind floor support a foot. Grouping by joint
// avoids treating the heel and toes as separate limbs at the field LOD.
import type { ArtworkId } from './artwork';

const quadrupeds = new Set<ArtworkId>(['horse', 'dray', 'camel', 'elephant', 'boar', 'deer', 'sheep', 'wolf']);

export interface FootPad {
  readonly joint: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly length: number;
}

export function footPads(key: ArtworkId | undefined, points: Float32Array, skin: Float32Array): FootPad[] | undefined {
  if (!key || !quadrupeds.has(key)) return undefined;
  const toes = new Map<number, number[]>();
  for (let i = 0; i < points.length; i += 3) {
    const joint = skin[i];
    if (points[i + 1] > .01 || joint !== skin[i + 1]) continue;
    let group = toes.get(joint);
    if (!group) toes.set(joint, group = []);
    group.push(i);
  }
  const feet: FootPad[] = [];
  for (const [joint, group] of toes) {
    const x = group.map(i => points[i]);
    const y = group.map(i => points[i + 1]);
    const z = group.map(i => points[i + 2]);
    const left = Math.min(...x), right = Math.max(...x);
    const heel = Math.min(...z), tip = Math.max(...z);
    // Soft border around the touching area, with a minimum visible spread
    // for the smallest split hooves. Height still comes from the actual sole.
    feet.push({
      joint, x: (left + right) * .5, y: Math.min(...y), z: (tip + heel) * .5,
      width: .24 + (right - left) * 1.2, length: .28 + (tip - heel) * 1.2,
    });
  }
  return feet;
}
