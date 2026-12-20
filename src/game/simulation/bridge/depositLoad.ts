import { gatherMultiplier, type AiState } from '../ai';
import type { GathererComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { playerResourcesCodec } from './bridgeStateSerialize';

/** A load pays the same amount, once, whether delivered by a carrier or
 *  deposited by a builder standing at a new economic building. */
export function depositLoad(
  accessor: BridgeStateAccessor,
  owner: number,
  worker: GathererComponent,
  aiState: AiState | undefined,
  ensureScore: (owner: number) => { resourcesGathered: number },
): void {
  const resource = worker.carriedResource;
  if (resource === null || worker.carriedAmount <= 0) return;
  const stockpile = accessor.get(playerResourcesCodec).get(owner);
  const deposited = Math.round(worker.carriedAmount * (aiState ? gatherMultiplier(aiState.difficulty) : 1));
  if (stockpile) {
    stockpile[resource] += deposited;
    accessor.markDirty(playerResourcesCodec);
  }
  ensureScore(owner).resourcesGathered += deposited;
  worker.carriedAmount = 0;
  worker.carriedResource = null;
  if (worker.shoreCatch) delete worker.shoreCatch;
}
