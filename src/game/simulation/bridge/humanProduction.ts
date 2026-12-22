import { productionQuote } from './productionQuote';
import { QUEUE_FULL, TRAINING_BATCH_SIZE } from '../productionProgress';
import { resourcesMissing, spendResources } from '../prototypeEconomyRules';
import type { PlayerResources, ResearchableTechnologyType, TrainableUnitType } from '../types';
import { playerResourcesCodec } from './bridgeStateSerialize';
import { admitHumanCommand } from './humanCommandBoundary';
import type { HumanInputOps, HumanInputOpsDeps } from './humanInputOps';
import { ownerResearchCost, ownerTrainingCost } from './ownerCosts';

type ProductionInput = Pick<HumanInputOpsDeps, 'world' | 'accessor' | 'humanPlayerId'
  | 'getSelectedEntityId' | 'isMatchRunning' | 'enqueueRejection'>;

export function createHumanProduction(deps: ProductionInput): Pick<HumanInputOps, 'queueTrainUnit' | 'queueResearch'> {
  const { world, humanPlayerId: owner, accessor, enqueueRejection, getSelectedEntityId, isMatchRunning } = deps;

  function selectedBuilding() {
    if (!isMatchRunning()) return null;
    const id = getSelectedEntityId();
    return id !== null && world.getComponent(id, 'building')?.owner === owner ? id : null;
  }

  function missingResource(price: Partial<PlayerResources>, fallback: string) {
    const stock = accessor.get(playerResourcesCodec).get(owner);
    const missing = stock && resourcesMissing(stock, price);
    return missing ? `Not enough ${missing}.` : fallback;
  }

  function queueTrainUnit(unitType: TrainableUnitType, batch = false): boolean {
    const buildingId = selectedBuilding();
    if (buildingId === null) return false;
    const check = world.precheckCommand('queue.train', { buildingId, unitType });
    if (!check.accepted) {
      const fallback = 'Cannot train that unit here.';
      enqueueRejection(check.code === 'insufficient_resources'
        ? missingResource(ownerTrainingCost(accessor, owner, unitType), fallback)
        : check.code === 'queue_full' || check.code === 'under_construction' ? check.message ?? fallback : fallback);
      return false;
    }
    const { slots, remaining } = productionQuote(deps, buildingId);
    const count = batch ? TRAINING_BATCH_SIZE : 1;
    const cost = ownerTrainingCost(accessor, owner, unitType);
    for (let i = 0; i < count; i++) {
      const missing = batch && remaining && resourcesMissing(remaining, cost);
      if (i >= slots || missing) {
        const why = i >= slots ? QUEUE_FULL : `Not enough ${missing}.`;
        enqueueRejection(i ? `Accepted ${i} of ${count}. ${why}` : why);
        return i > 0;
      }
      const result = admitHumanCommand(world, 'queue.train', { buildingId, unitType });
      if (!result.accepted) {
        enqueueRejection(result.message ?? 'Cannot train that unit here.');
        return i > 0;
      }
      if (batch && remaining) spendResources(remaining, cost);
    }
    return true;
  }

  function queueResearch(technologyType: ResearchableTechnologyType): boolean {
    const buildingId = selectedBuilding();
    if (buildingId === null) return false;
    if (productionQuote(deps, buildingId).slots <= 0) {
      enqueueRejection(QUEUE_FULL);
      return false;
    }
    const result = admitHumanCommand(world, 'queue.research', { buildingId, technologyType });
    if (result.accepted) return true;
    const fallback = 'Cannot research that here.';
    enqueueRejection(result.code === 'insufficient_resources'
      ? missingResource(ownerResearchCost(world, accessor, owner, technologyType), fallback)
      : result.message ?? fallback);
    return false;
  }

  return { queueTrainUnit, queueResearch };
}
