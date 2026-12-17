import type { VisibilityMap } from 'civ-engine';

import { isMonasticUnit } from '../monasticUnits';
import type { UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec } from './bridgeStateSerialize';
import { createDefenceMask, type GatherDangerLookup } from './gatherRouteSafety';
import { visibleDefences } from './visibleDefences';

export function createRelicDangerLookup(accessor: BridgeStateAccessor, visibility: VisibilityMap): GatherDangerLookup {
  const danger = createDefenceMask();
  return (world, id) => {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit || !isMonasticUnit(unit.unitType) || !accessor.get(aiStatesCodec).has(unit.owner)) return;
    return danger(world, unit.owner, visibleDefences(world, unit.owner, accessor, visibility));
  };
}
