import { civMonkHealRangeMultiplier } from '../civBuildingBonuses';
import { EMPTY_TECH_SET } from '../economyTechEffects';
import { monkConvertRangeBonus } from '../monasteryTechEffects';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { playerCivilizationsCodec, researchedTechnologiesCodec } from './bridgeStateSerialize';
import type { MonkTask } from './sharedTypes';

// Healing, picking up and depositing normally use the same range.
export const MONK_ACTION_RANGE = 4;
const MONK_CONVERT_RANGE = 9;

// Traffic and the actual task must agree on when the Monk stops walking.
export function monkActionRange(accessor: BridgeStateAccessor, owner: number, kind: MonkTask['kind']): number {
  if (kind === 'convert') {
    return MONK_CONVERT_RANGE + monkConvertRangeBonus(accessor.get(researchedTechnologiesCodec).get(owner) ?? EMPTY_TECH_SET);
  }
  if (kind === 'heal') {
    return MONK_ACTION_RANGE * civMonkHealRangeMultiplier(accessor.get(playerCivilizationsCodec).get(owner));
  }
  return MONK_ACTION_RANGE;
}
