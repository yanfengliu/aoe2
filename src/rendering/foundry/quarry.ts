import type { ProjectedEntityView } from '../../game/simulation/types';

type Cut = NonNullable<ProjectedEntityView['oreCut']>;

export interface QuarryDetail {
  readonly key: string;
  readonly close: boolean;
  readonly cut: Cut;
}

const stages = [1, 2, 3] as const;
const surfaces = [false, true].flatMap(close => stages.map(cut => ({
  key: 'quarry' + cut + (close ? 'close' : 'field'), close, cut,
})));

export function quarryDetail(cut: Cut, close: boolean): QuarryDetail {
  return surfaces[cut - 1 + (close ? 3 : 0)]!;
}

// A shelf advances down the seam with each quarter taken. Keep a little
// relief on the worked face so the quartz, seams and cracks stay legible.
const relief = .23;
// The first bed cuts into even the low double slab. Later beds have
// equal spacing until the remaining shelf reaches the loose stone.
const ledge = (cut: Cut) => .8 - cut * .174;
export function quarryHeight(cut?: Cut): number {
  return cut ? relief + (1 - relief) * ledge(cut) : 1;
}

/** Shape the batch geometry once per stage. The same point always gets
 * the same cut on both sides of a material seam. A bed below the cut,
 * including the small stones on the ground, is completely undisturbed.
 * The whole result is normalized to the height of the projected shadow. */
export function excavate(
  positions: Float32Array, colors: Float32Array, size: readonly number[], cut: Cut,
): void {
  const height = size[1];
  const scale = quarryHeight(cut);
  const level = ledge(cut);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] / size[0], z = positions[i + 2] / size[2];
    const along = .83 * x + .56 * z;
    const across = .83 * z - .56 * x;
    // Two intersecting planes leave an uneven, sloping working face.
    const bevel = Math.max(0, .29 * along + .056, .24 * across - .03);
    const shelf = Math.max(.17, level - bevel);
    const shaved = Math.max(0, positions[i + 1] / height - shelf) * (1 - relief);
    positions[i + 1] = (positions[i + 1] - shaved * height) / scale;
    if (shaved <= 0) continue;
    // Freshly exposed stone catches more light. Keep the native pigment
    // contrast across the fault and do not bleach the gold.
    const lift = 1 + Math.min(.34, shaved * 2.6);
    for (let k = 0; k < 3; k++) colors[i + k] = Math.min(1, colors[i + k] * lift);
  }
}
