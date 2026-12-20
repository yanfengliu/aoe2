import { ANIMAL_FALL_TICKS, ANIMAL_STRIKE_TICKS } from '../../game/simulation/animalStrike';
import { TPS } from '../../game/simulation/prototypeScenario';
import { clamp01, smoothstep } from '../voxel/voxelMath';

// Sample the same game clock as movement and combat. All three worker
// rigs have the hand high near .6 in the action clip and down at 1.
export function knifePhase(timeMs: number, hit: number): number {
  // Leave time to plant the feet after the last interpolated step.
  const progress = clamp01(1 + (timeMs * TPS / 1000 - hit) / (ANIMAL_STRIKE_TICKS - 3));
  return .2 + .8 * progress;
}

export function fallProgress(timeMs: number, hit: number | undefined): number {
  return hit === undefined ? 1 : smoothstep((timeMs * TPS / 1000 - hit) / ANIMAL_FALL_TICKS);
}
