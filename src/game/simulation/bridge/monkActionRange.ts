import { civMonkHealRangeMultiplier } from '../civBuildingBonuses';
import { EMPTY_TECH_SET } from '../economyTechEffects';
import { monkConvertRangeBonus } from '../monasteryTechEffects';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { constructionStatesCodec, monkCarriedRelicCodec, playerCivilizationsCodec, researchedTechnologiesCodec } from './bridgeStateSerialize';
import type { MonkTask } from './sharedTypes';

// Check on assignment and again on execution, including restored orders.
export function monkTaskAllowed(accessor: BridgeStateAccessor, monkId: number, task: MonkTask): boolean {
  if (accessor.get(monkCarriedRelicCodec).has(monkId) !== (task.kind === 'deposit')) return false;
  return task.kind !== 'deposit' || accessor.get(constructionStatesCodec).get(task.targetEntityRef.id)?.isComplete !== false;
}

const MONK_HEAL_RANGE = 4;
// A carrier has to reach the object or the wall of the Monastery.
// Old recordings used healing distance for both jobs.
export function relicReach(legacyReplay = false): number {
  return legacyReplay ? 4 : 1;
}
const MONK_CONVERT_RANGE = 9;

// Traffic and the actual task must agree on when the Monk stops walking.
export function monkActionRange(accessor: BridgeStateAccessor, owner: number, kind: MonkTask['kind'], legacyReplay = false): number {
  if (kind === 'convert') {
    return MONK_CONVERT_RANGE + monkConvertRangeBonus(accessor.get(researchedTechnologiesCodec).get(owner) ?? EMPTY_TECH_SET);
  }
  if (kind === 'heal') {
    return MONK_HEAL_RANGE * civMonkHealRangeMultiplier(accessor.get(playerCivilizationsCodec).get(owner));
  }
  return relicReach(legacyReplay);
}
