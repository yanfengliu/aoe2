// Live buildings already satisfy prerequisites, including in old saves.
// Remember only the completed prerequisites that changed hands or were
// destroyed. Age advancement separately counts the standing structures.
import type { BuildingComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { constructionStatesCodec, priorPrerequisitesCodec } from './bridgeStateSerialize';

export function retainUnlock(
  accessor: BridgeStateAccessor, id: number, building: BuildingComponent,
): void {
  const { owner, buildingType } = building;
  if (buildingType !== 'mill' && buildingType !== 'barracks' && buildingType !== 'blacksmith') return;
  if (accessor.get(constructionStatesCodec).get(id)?.isComplete === false) return;
  const prior = accessor.get(priorPrerequisitesCodec).get(owner);
  if (prior?.has(buildingType)) return;
  accessor.mutate(priorPrerequisitesCodec, map => map.set(owner, new Set(prior).add(buildingType)));
}
