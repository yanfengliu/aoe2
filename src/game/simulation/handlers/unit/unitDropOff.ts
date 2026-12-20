// Deliver what is already in hand. Keep the original node or construction
// order so that this shortcut never silently turns into a new gather order.
import type { GameWorld } from '../../bridge/pureHelpers';
import type { BridgeStateAccessor } from '../../bridge/bridgeStateAccessor';
import { gathererDropOffStuckSinceTickCodec } from '../../bridge/bridgeStateSerialize';
import { collectDropOffBuildings } from '../../bridge/dropOffBuildings';
import { activeJob } from '../../bridge/shelterWork';
import type { GathererComponent, UnitComponent } from '../../types';
import { gathersResources } from '../../unitDomain';

type Dependencies = {
  accessor: BridgeStateAccessor;
  humanPlayerId: number;
  clearUnitCommand: (id: number) => void;
};

function carrier(world: GameWorld, id: number, owner: number): GathererComponent | null {
  if (!Number.isSafeInteger(id) || id < 0 || !world.isAlive(id) || !world.getComponent(id, 'position')) return null;
  const unit = world.getComponent<UnitComponent>(id, 'unit');
  if (!unit || unit.owner !== owner || !gathersResources(unit.unitType)) return null;
  const worker = world.getComponent<GathererComponent>(id, 'gatherer');
  return worker?.carriedResource && worker.carriedAmount > 0 ? worker : null;
}

export function registerDropOff(world: GameWorld, deps: Dependencies): void {
  const { accessor, humanPlayerId } = deps;
  world.registerValidator('unit.dropOff', ({ unitId }) => {
    const worker = carrier(world, unitId, humanPlayerId);
    if (!worker?.carriedResource) return { code: 'empty', message: 'No resources to drop off.' };
    return collectDropOffBuildings(world, accessor, humanPlayerId, worker.carriedResource).length > 0
      || { code: 'missing_drop_off', message: 'Build a place to drop off these resources.' };
  });
  world.registerHandler('unit.dropOff', ({ unitId }) => {
    const worker = carrier(world, unitId, humanPlayerId);
    if (!worker) return;
    const interrupted = activeJob(world, accessor, unitId, worker);
    if (interrupted?.kind === 'build' || interrupted?.kind === 'repair') worker.afterDelivery = interrupted;
    deps.clearUnitCommand(unitId);
    delete worker.delivery;
    worker.task = 'to-dropoff';
    worker.dropOffBuildingId = null;
    worker.gatherProgressTicks = 0;
    accessor.mutate(gathererDropOffStuckSinceTickCodec, stuck => stuck.delete(unitId));
  });
}
