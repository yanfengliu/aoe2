// A worker's last job belongs to the worker, including while walking to
// shelter. Never replay a context click on a destroyed or converted target.
import type { GathererComponent, ShelterJob, ShelterWork, UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { isPlayerTaskedVillager } from './gatherCarryOn';
import { aiStatesCodec, garrisonedByBuildingCodec, unitCommandsCodec } from './bridgeStateSerialize';
import type { GameWorld } from './pureHelpers';
import type { UnitCommandOps } from './unitCommandOps';

type WorkCommands = Pick<UnitCommandOps, 'setUnitGatherCommandDirect' | 'setUnitBuildCommandDirect' | 'resumeRepair' | 'setUnitMoveCommandDirect' | 'appendMoveWaypointDirect'>;

export function activeJob(world: GameWorld, accessor: BridgeStateAccessor, id: number, worker: GathererComponent): ShelterJob | undefined {
  const order = accessor.get(unitCommandsCodec).get(id);
  if (order?.type === 'garrison') return worker.shelter?.job;
  if (order?.type === 'move') {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (unit && isPlayerTaskedVillager(unit.owner, unit.unitType, accessor.get(aiStatesCodec).has(unit.owner))) {
      return {
        kind: 'move', target: { ...order.target },
        ...(order.queuedTargets ? { queuedTargets: order.queuedTargets.map(point => ({ ...point })) } : {}),
      };
    }
  }
  if (order?.type === 'build' && order.buildingRef) {
    return {
      kind: 'build', sites: [order.buildingRef, ...(order.queuedBuildRefs ?? [])],
      ...(order.helpSite ? { helpSite: order.helpSite } : {}),
    };
  }
  if (order?.type === 'repair') {
    const target = order.buildingRef ?? order.targetEntityRef;
    if (target) return { kind: 'repair', target };
  }
  if (!order && worker.task !== 'idle') {
    const target = worker.targetResourceId === null ? null : world.getEntityRef(worker.targetResourceId);
    const delivering = worker.task === 'to-dropoff';
    const route = worker.automaticGather ? { automaticGather: true as const } : {};
    if (target) return { kind: 'gather', target, delivering, ...route };
    if (delivering) return { kind: 'deliver', ...route,
      ...(worker.delivery ? { site: worker.delivery } : {}),
      ...(worker.afterDelivery ? { then: worker.afterDelivery } : {}),
    };
  } else if (!order) {
    const at = world.getComponent(id, 'position');
    if (at) return { kind: 'idle', at: { x: at.x, y: at.y } };
  }
  return undefined;
}

export function workBeforeShelter(world: GameWorld, accessor: BridgeStateAccessor, id: number, bell: boolean): ShelterWork | undefined {
  const worker = world.getComponent<GathererComponent>(id, 'gatherer');
  if (!worker || world.getComponent<UnitComponent>(id, 'unit')?.unitType !== 'villager') return;
  const job = activeJob(world, accessor, id, worker);
  return job ? { bell, job } : bell ? { bell } : undefined;
}

export function returnToWork(
  world: GameWorld, accessor: BridgeStateAccessor, commands: WorkCommands, id: number, job: ShelterJob | undefined,
): void {
  if (!job) return;
  const worker = world.getComponent<GathererComponent>(id, 'gatherer');
  // A delivery interrupted by the alarm can finish on entry to the
  // Town Center. Resume its construction or repair order directly.
  if (job.kind === 'deliver' && job.then && worker?.carriedAmount === 0) job = job.then;
  if (job.kind === 'move') {
    if (commands.setUnitMoveCommandDirect(id, job.target)) {
      for (const point of job.queuedTargets ?? []) commands.appendMoveWaypointDirect(id, point);
    }
    return;
  }
  if (job.kind === 'idle') {
    commands.setUnitMoveCommandDirect(id, job.at);
    return;
  }
  if (job.kind === 'repair') {
    if (world.isCurrent(job.target)) commands.resumeRepair(id, job.target.id);
    return;
  }
  if (job.kind === 'build') {
    for (const [index, site] of job.sites.entries()) {
      if (!world.isCurrent(site) || !commands.setUnitBuildCommandDirect(id, site.id)) continue;
      const rest = job.sites.slice(index + 1);
      const help = job.helpSite;
      if (rest.length || help) accessor.mutate(unitCommandsCodec, orders => {
        const order = orders.get(id);
        if (order?.type !== 'build') return;
        if (rest.length) order.queuedBuildRefs = rest;
        if (help && world.isCurrent(help) && (site.id === help.id || rest.some(next => next.id === help.id))) {
          order.helpSite = help;
        }
      });
      break;
    }
    return;
  }
  if (!worker) return;
  const assigned = job.kind === 'gather' && world.isCurrent(job.target)
    && commands.setUnitGatherCommandDirect(id, job.target.id);
  if (job.automaticGather && (assigned || worker.carriedAmount > 0)) worker.automaticGather = true;
  // A full or orphaned load must still get home, even if its node vanished.
  if (worker.carriedAmount > 0 && (!assigned || (job.kind === 'gather' && job.delivering))) {
    worker.task = 'to-dropoff';
    if (job.kind === 'deliver' && job.site) worker.delivery = job.site;
    if (job.kind === 'deliver' && job.then) worker.afterDelivery = job.then;
  }
}

export function hasShelteringWorkers(world: GameWorld, accessor: BridgeStateAccessor, owner: number, bellOnly = false): boolean {
  const matches = (id: number) => {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    return unit?.owner === owner && unit.unitType === 'villager'
      && (!bellOnly || world.getComponent<GathererComponent>(id, 'gatherer')?.shelter?.bell);
  };
  for (const [buildingId, occupants] of accessor.get(garrisonedByBuildingCodec)) {
    // Transports use the same passenger list. The bell never unloads ships.
    if (world.getComponent(buildingId, 'building') && occupants.some(matches)) return true;
  }
  for (const [id, order] of accessor.get(unitCommandsCodec)) {
    if (order.type === 'garrison' && order.buildingRef && matches(id)) return true;
  }
  return false;
}
