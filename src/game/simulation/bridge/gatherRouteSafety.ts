// Automatic gathering needs one definition of safe ground for both legs.
// A target has a one-cell margin because its worker stands beside it. A
// walker already occupies the cell being tested, so use the actual reach.
import type { Position, VisibilityMap } from 'civ-engine';

import type { GathererComponent, UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec } from './bridgeStateSerialize';
import type { EnemyStaticDefenceLookup } from './enemyDefenceRange';
import { knownDefences, type Defence } from './visibleDefences';
import { isPlayerTaskedVillager } from './gatherCarryOn';
import { buildingFootprint, distanceFromBuildingFootprint, type GameWorld } from './pureHelpers';

export interface GatherDanger {
  readonly revision: number;
  readonly cells: Readonly<Uint8Array>;
}
export type GatherDangerLookup = (world: GameWorld, unitId: number, probe?: 'automatic' | 'shelter') => GatherDanger | undefined;

function coveredCells(world: GameWorld, threats: readonly Defence[]): Uint8Array {
  const { width, height } = world.grid;
  const cells = new Uint8Array(width * height);
  for (const { anchor, attackRange, buildingType } of threats) {
    const size = buildingFootprint(buildingType);
    const left = Math.max(0, anchor.x - attackRange);
    const top = Math.max(0, anchor.y - attackRange);
    const right = Math.min(width, anchor.x + size.width + attackRange);
    const bottom = Math.min(height, anchor.y + size.height + attackRange);
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        if (distanceFromBuildingFootprint(anchor, size, { x, y }) <= attackRange) {
          cells[y * width + x] = 1;
        }
      }
    }
  }
  return cells;
}

interface Entry {
  threats: readonly Defence[];
  geometry: string;
  mask: GatherDanger;
}

// Defence lists are stable for a tick. The mask lives much longer. A range
// upgrade, completion or alliance change can alter it even when no terrain
// changed. Revision numbers identify cache entries only, never game state.
export function createGatherDangerLookup(
  accessor: BridgeStateAccessor,
  enemies: EnemyStaticDefenceLookup,
  visibility?: VisibilityMap,
): GatherDangerLookup {
  const danger = createDefenceMask();
  // Every worker of the player shares the same view this tick. The list
  // includes remembered buildings, so a return trip can lose sight of a
  // tower without taking a shortcut through its firing line.
  let player: { world: GameWorld; tick: number; owner: number; mask?: GatherDanger } | undefined;
  return (world, unitId, probe) => {
    const unit = world.getComponent<UnitComponent>(unitId, 'unit');
    if (unit?.unitType !== 'villager') return undefined;
    const gatherer = world.getComponent<GathererComponent>(unitId, 'gatherer');
    if (!gatherer) return;
    const { owner } = unit;
    if (isPlayerTaskedVillager(owner, unit.unitType, accessor.get(aiStatesCodec).has(owner))) {
      // Probe before assigning the job. A direct click on the very same
      // resource can legitimately take another route.
      if (!visibility || (!gatherer.automaticGather && !probe)) return;
      if (player?.world !== world || player.tick !== world.tick || player.owner !== owner) {
        const mask = danger(world, owner, knownDefences(world, owner, accessor, visibility));
        player = { world, tick: world.tick, owner, mask };
      }
      return player.mask;
    }
    if (probe !== 'shelter' && !gatherer.hasExplicitGatherOrder) return danger(world, owner, enemies(world, owner));
  };
}

export function createDefenceMask() {
  const owners = new Map<number, Entry>();
  let previousWorld: GameWorld | undefined;
  let revision = 0;
  return (world: GameWorld, owner: number, threats: readonly Defence[]): GatherDanger | undefined => {
    if (previousWorld !== world) {
      previousWorld = world;
      owners.clear();
    }
    if (threats.length === 0) return undefined;
    const cached = owners.get(owner);
    if (cached?.threats === threats) return cached.mask;
    const geometry = threats.map(({ anchor, attackRange, buildingType }) =>
      `${buildingType}:${anchor.x},${anchor.y}:${attackRange}`
    ).join('|');
    if (cached?.geometry === geometry) {
      cached.threats = threats;
      return cached.mask;
    }
    const mask = { revision: ++revision, cells: coveredCells(world, threats) };
    owners.set(owner, { threats, geometry, mask });
    return mask;
  };
}

// Keep the ordinary last-resort approach to an exposed target. A unit
// caught inside a newly completed defence must also be able to walk out.
export function avoidOnApproach(
  danger: GatherDanger | undefined, width: number, start: Position, target: Position,
): GatherDanger | undefined {
  return danger?.cells[start.y * width + start.x] || danger?.cells[target.y * width + target.x]
    ? undefined : danger;
}
