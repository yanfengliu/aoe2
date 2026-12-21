// The Drop Relic key acts on one selected carrier. A second press while
// paused should reach the next carrier, even in a mixed group.
import { endPatrol } from './patrolCommandOps';
import type { Position } from 'civ-engine';
import { currentHumanGesture } from '../commandTransfer';
import { canCarryRelics } from '../monasticUnits';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { monkCarriedRelicCodec, monkTasksCodec } from './bridgeStateSerialize';
import { admitHumanCommand } from './humanCommandBoundary';
import type { GameCommands, GameWorld } from './pureHelpers';
import type { QueuedEntityOrderOps } from './queuedEntityOrderOps';
import { findRelicLandingCells, type RelicLandingDeps } from './relicGround';

type Drop = GameCommands['monk.dropRelic'];

export function issueSelectedRelicDrop(
  world: GameWorld, accessor: BridgeStateAccessor, selected: readonly number[], reject: (message: string) => void,
): boolean {
  const pending = currentHumanGesture(world);
  const hands = accessor.get(monkCarriedRelicCodec);
  let reason: string | undefined;
  for (const unitId of selected) {
    const relicId = hands.get(unitId);
    if (relicId === undefined) continue;
    if (pending.some(cmd => cmd.type === 'monk.dropRelic' && cmd.data.unitId === unitId)) continue;
    const unit = world.getEntityRef(unitId);
    const relic = world.getEntityRef(relicId);
    if (!unit || !relic) continue;
    const result = admitHumanCommand(world, 'monk.dropRelic', {
      unitId, unitGeneration: unit.generation, relicId, relicGeneration: relic.generation,
    });
    if (result.accepted) return true;
    reason = result.message;
  }
  if (reason) reject(reason);
  return false;
}

interface DropDeps {
  accessor: BridgeStateAccessor;
  humanPlayerId: number;
  reportRefusal?: (message: string) => void;
  landing: RelicLandingDeps;
  clearUnitCommand(id: number): void;
  queuedOrders: Pick<QueuedEntityOrderOps, 'wipeQueuedEntityOrders'>;
  syncOccupancyForEntity(id: number): void;
  markOutOfBandRenderChange(): void;
}

export function registerRelicDrop(world: GameWorld, deps: DropDeps): void {
  const { accessor, humanPlayerId, landing } = deps;

  function destination({ unitId, unitGeneration, relicId, relicGeneration }: Drop) {
    const unit = world.getComponent(unitId, 'unit');
    const from = world.getComponent<Position>(unitId, 'position');
    if (!from || unit?.owner !== humanPlayerId || !canCarryRelics(unit.unitType)
      || !world.isCurrent({ id: unitId, generation: unitGeneration })
      || !world.isCurrent({ id: relicId, generation: relicGeneration })
      || world.getComponent(relicId, 'resource')?.resourceType !== 'relic'
      || accessor.get(monkCarriedRelicCodec).get(unitId) !== relicId) {
      return { code: 'no_relic', message: 'This unit is no longer carrying that relic.' };
    }

    // The living carrier keeps its cell. Never search beyond a shared edge.
    const [cell] = findRelicLandingCells(landing, from, { width: 1, height: 1 }, 1, 1, 1);
    return cell ? { cell } : { code: 'no_room', message: 'Make room beside the carrier to drop the relic.' };
  }

  world.registerValidator('monk.dropRelic', data => {
    const result = destination(data);
    return result.cell ? true : result;
  });
  world.registerHandler('monk.dropRelic', data => {
    // An earlier order can take the last free cell. Preserve the old
    // errand, its Shift route and the carried object on every failed drop.
    const result = destination(data);
    const { cell } = result;
    if (!cell) {
      if (result.code === 'no_room') deps.reportRefusal?.(result.message);
      return;
    }
    const { unitId, relicId } = data;
    endPatrol(accessor, unitId);
    deps.clearUnitCommand(unitId);
    deps.queuedOrders.wipeQueuedEntityOrders(unitId);
    accessor.mutate(monkTasksCodec, tasks => tasks.delete(unitId));
    accessor.mutate(monkCarriedRelicCodec, hands => hands.delete(unitId));
    world.setPosition(relicId, cell);
    deps.syncOccupancyForEntity(relicId);
    deps.markOutOfBandRenderChange();
  });
}
