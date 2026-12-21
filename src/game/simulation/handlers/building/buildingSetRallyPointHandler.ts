// Handler for `building.setRallyPoint` command (DESIGN v17 §6.2 / §6.4).
// Direct mutation via accessor: writes to world.state.aoe2.rallyPoints. No
// re-check needed — rally points have no resource cost or shared-state
// race condition.

import type { Position, World } from 'civ-engine';

import type { GameCommands, GameEvents, GameComponents } from '../../bridge/pureHelpers';
import type { BridgeStateAccessor } from '../../bridge/bridgeStateAccessor';
import type { BuildingComponent } from '../../types';
import { setRallyPoint } from '../../bridge/rallyOrders';
import { rallyPointsCodec } from '../../bridge/bridgeStateSerialize';

export interface BuildingSetRallyPointHandlerDeps {
  // Phase 2D: rallyPoints migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
}

export type BuildingSetRallyPointHandler = (
  data: GameCommands['building.setRallyPoint'],
  world: World<GameEvents, GameCommands, GameComponents>,
) => void;

export function makeBuildingSetRallyPointHandler(
  deps: BuildingSetRallyPointHandlerDeps,
): BuildingSetRallyPointHandler {
  return (data, world) => {
    deps.accessor.mutate(rallyPointsCodec, (m) => {
      const { buildingId, target, queue } = data;
      const at = queue ? world.getComponent<Position>(buildingId, 'position') : undefined;
      const type = queue ? world.getComponent<BuildingComponent>(buildingId, 'building')?.buildingType : undefined;
      m.set(buildingId, setRallyPoint(m.get(buildingId), target, queue, at, type));
    });
  };
}
