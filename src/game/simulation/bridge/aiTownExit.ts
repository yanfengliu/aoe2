import type { Position } from 'civ-engine';

import { canGatherResource, resourceKindToEconomyResource } from '../prototypeEconomyRules';
import { isStaticMemorableResourceType } from '../prototypeUnitRules';
import type { GathererComponent, ResourceComponent, UnitComponent } from '../types';
import { CARDINAL_NEIGHBOR_OFFSETS } from './bridgeConstants';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec } from './bridgeStateSerialize';
import { isInsideDefenceReach, type EnemyStaticDefenceLookup } from './enemyDefenceRange';
import type { GatherDangerLookup } from './gatherRouteSafety';
import { buildingFootprint, distanceFromBuildingFootprint, type GameWorld } from './pureHelpers';

const LOCAL_WORK = 4;
const TOWN_CIRCUIT = 16;

interface ExitDeps {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  isHarvestableResource(id: number, resource: ResourceComponent): boolean;
  isVisible(owner: number, id: number): boolean;
  isCellPassableForUnit(unitId: number, x: number, y: number): boolean;
  enemyStaticDefences: EnemyStaticDefenceLookup;
  gatherDangerFor: GatherDangerLookup;
}

// A river or a wall can put the foreground exit an entire valley away from
// a farm beside the town. Return only short alternatives. The ordinary
// spawn and slot checks still decide whether any of them is a legal exit.
export function createWorkExits(deps: ExitDeps) {
  const { world, accessor } = deps;
  const { width, height } = world.grid;
  const town = buildingFootprint('town-center');
  return (worker: number, home: Position, front: Position, perimeter: Position[]): Position[] | undefined => {
    const unit = world.getComponent<UnitComponent>(worker, 'unit');
    if (unit?.unitType !== 'villager' || !accessor.get(aiStatesCodec).has(unit.owner)) return;
    const job = world.getComponent<GathererComponent>(worker, 'gatherer');
    if (!job || job.hasExplicitGatherOrder) return;

    const targets: Position[] = [];
    const threats = deps.enemyStaticDefences(world, unit.owner);
    for (const id of world.query('position', 'resource')) {
      const p = world.getComponent<Position>(id, 'position')!;
      if (distanceFromBuildingFootprint(home, town, p) > LOCAL_WORK) continue;
      const node = world.getComponent<ResourceComponent>(id, 'resource')!;
      const kind = node.resourceType;
      if (kind !== 'farm' && !isStaticMemorableResourceType(kind)) continue;
      if (resourceKindToEconomyResource(kind) !== job.desiredResource) continue;
      if (!canGatherResource(unit.owner, kind === 'farm', node.baseOwner)) continue;
      if (!deps.isHarvestableResource(id, node) || !deps.isVisible(unit.owner, id)) continue;
      if (!isInsideDefenceReach(p, threats)) targets.push(p);
    }
    if (targets.length === 0) return;

    // A single reverse search from all usable work cells. Stop as soon as
    // any job is close enough to the normal exit, even if another is closer.
    const danger = deps.gatherDangerFor(world, worker)?.cells;
    const key = (p: Position) => p.y * width + p.x;
    const distance = new Int8Array(width * height).fill(-1);
    const queue: number[] = [];
    function neighbors(x: number, y: number, steps: number): void {
      for (const d of CARDINAL_NEIGHBOR_OFFSETS) {
        const nx = x + d.x;
        const ny = y + d.y;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const cell = ny * width + nx;
        if (distance[cell] !== -1 || danger?.[cell]) continue;
        if (!deps.isCellPassableForUnit(worker, nx, ny)) {
          distance[cell] = -2;
          continue;
        }
        distance[cell] = steps;
        queue.push(cell);
      }
    }
    for (const p of targets) neighbors(p.x, p.y, 0);
    const ordinary = key(front);
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!;
      if (cell === ordinary) return;
      const steps = distance[cell]!;
      if (steps < TOWN_CIRCUIT) neighbors(cell % width, Math.floor(cell / width), steps + 1);
    }
    return perimeter
      .filter(p => distance[key(p)]! >= 0 && distance[key(p)]! <= LOCAL_WORK)
      .sort((a, b) => distance[key(a)]! - distance[key(b)]!);
  };
}
