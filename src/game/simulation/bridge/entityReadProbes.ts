// Per-entity read probes for the renderer and HUD: health, wildlife life
// state, active work and facing. Extracted from `selectionStateOps` (which
// owns the selection-panel assembly) for the 500-LOC budget — these are
// projection inputs, not selection state.

import type {
  BuildingComponent,
  GathererComponent,
  ResourceComponent,
  UnitComponent,
  ProjectedWork,
} from '../types';
import { gatherTicksFor } from '../prototypeEconomyRules';
import { gatherWorkPerTick } from '../economyTechEffects';
import { axeProgress, nextChop, standingTree } from '../treeFelling';
import { ANIMAL_STRIKE_TICKS } from '../animalStrike';
import type { Position } from 'civ-engine';
import { buildingFootprint, distanceFromBuildingFootprint, type GameWorld } from './pureHelpers';
import { isHiddenUnstartedFoundation } from './unstartedFoundations';
import { unitMinAttackRange } from '../prototypeUnitRules';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  buildingHealthStatesCodec,
  constructionStatesCodec,
  combatStatesCodec,
  playerCivilizationsCodec,
  researchedTechnologiesCodec,
  unitCommandsCodec,
  wildlifeStatesCodec,
} from './bridgeStateSerialize';

export interface ProjectedHealth {
  currentHp: number;
  maxHp: number;
  /** Fraction of the work done on a visible site, independent of hits. */
  buildProgress?: number;
}

export interface BuildingContact { x: number; y: number; width: number; height: number }

export function createEntityReadProbes(deps: {
  world: GameWorld;
  accessor: BridgeStateAccessor;
}) {
  const { world, accessor } = deps;

  function getEntityHealth(id: number): ProjectedHealth | null {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (unit) {
      const combat = accessor.get(combatStatesCodec).get(id);
      if (!combat) {
        return null;
      }
      return { currentHp: combat.currentHp, maxHp: combat.maxHp };
    }

    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (building) {
      const health = accessor.get(buildingHealthStatesCodec).get(id);
      if (!health) {
        return null;
      }
      const site = accessor.get(constructionStatesCodec).get(id);
      const result: ProjectedHealth = { currentHp: health.currentHp, maxHp: health.maxHp };
      if (site && !site.isComplete && site.totalBuildTicks > 0) {
        result.buildProgress = Math.max(0, Math.min(1, site.buildProgressTicks / site.totalBuildTicks));
      }
      return result;
    }

    const resource = world.getComponent<ResourceComponent>(id, 'resource');
    if (resource) {
      const wildlife = accessor.get(wildlifeStatesCodec).get(id);
      if (!wildlife || !wildlife.isAlive) {
        return null;
      }
      return { currentHp: wildlife.currentHp, maxHp: wildlife.maxHp };
    }

    return null;
  }

  // Spec §14.5 carcass: the renderer needs wildlife LIFE state explicitly.
  // `getEntityHealth` deliberately returns null for a corpse (no HP bar), so
  // it cannot answer "is this a carcass or a rock?" — this can.
  function getWildlifeAlive(id: number): boolean | undefined {
    const node = world.getComponent<ResourceComponent>(id, 'resource');
    if (!node) return undefined;
    if (node.resourceType === 'sheep' || node.resourceType === 'deer') return !node.carcass;
    return accessor.get(wildlifeStatesCodec).get(id)?.isAlive;
  }

  // Spec §14.5 work animation: the smallest honest carrier for "this villager
  // is working". Build/repair from the SAME `unitCommands` predicate the HUD
  // reads; gathering (v0.3.113) from the gatherer task, which is true only AT
  // the resource — not walking, not hauling. v0.3.121 names the WORK: the
  // renderer swings a different arc for an axe, a pick, and a picking hand.
  function getUnitWork(id: number, localOwner?: number): ProjectedWork | undefined {
    const order = accessor.get(unitCommandsCodec).get(id);
    if (order?.type === 'build' || order?.type === 'repair') {
      const workTarget = order.buildingRef ?? order.targetEntityRef;
      return { activeVerb: 'building', workTarget };
    }
    const gatherer = world.getComponent<GathererComponent>(id, 'gatherer');
    if ((gatherer?.task !== 'gathering' && gatherer?.task !== 'striking') || gatherer.targetResourceId === null) return undefined;
    const resource = world.getComponent<ResourceComponent>(gatherer.targetResourceId, 'resource');
    if (!resource) return undefined;
    const workTarget = world.getEntityRef(gatherer.targetResourceId) ?? undefined;
    if (resource.resourceType === 'tree') {
      const progress = axeProgress(resource, gatherer.gatherProgressTicks);
      const strikeTick = standingTree(resource) ? world.tick + 1 + nextChop(progress) - progress
        : resource.treeFall?.tick;
      return { activeVerb: 'chopping', workTarget, strikeTick };
    }
    if (resource.resourceType === 'gold-mine' || resource.resourceType === 'stone-mine') {
      if (localOwner === undefined) return { activeVerb: 'mining', workTarget };
      const rate = gatherWorkPerTick(
        accessor.get(researchedTechnologiesCodec).get(localOwner),
        accessor.get(playerCivilizationsCodec).get(localOwner),
        resource.resourceType,
      );
      const cycle = gatherTicksFor(resource.resourceType);
      const mining = { tick: world.tick, progress: gatherer.gatherProgressTicks, rate, cycle,
        loaded: gatherer.carriedAmount > 0 };
      return { activeVerb: 'mining', workTarget, mining };
    }
    if (resource.resourceType === 'sheep' || resource.resourceType === 'boar' || resource.resourceType === 'deer') {
      if (gatherer.task === 'striking' && !resource.carcass) {
        const strikeTick = world.tick + ANIMAL_STRIKE_TICKS + 1 - gatherer.gatherProgressTicks;
        return { activeVerb: 'striking', workTarget, strikeTick };
      }
      const strikeTick = resource.strikeTick;
      return { activeVerb: 'butchering', workTarget, strikeTick };
    }
    if (resource.resourceType === 'farm') return { activeVerb: 'farming', workTarget };
    if (resource.resourceType === 'fish') return { activeVerb: 'fishing', workTarget };
    return { activeVerb: 'foraging', workTarget };
  }

  // A save contains the current order and cooldown, never an animation
  // history. Resolve a live building in range, leaving sight and ownership
  // to the projector for the selected perspective.
  function getBuildingContact(id: number): BuildingContact | undefined {
    const order = accessor.get(unitCommandsCodec).get(id);
    if (order?.type !== 'attack' || order.targetEntityKind !== 'building') return;
    const ref = order.targetEntityRef;
    if (!ref || world.getEntityRef(ref.id)?.generation !== ref.generation) return;
    const combat = accessor.get(combatStatesCodec).get(id);
    if (!combat || combat.cooldownTicks <= 0) return;
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    const from = world.getComponent<Position>(id, 'position');
    const building = world.getComponent<BuildingComponent>(ref.id, 'building');
    const at = world.getComponent<Position>(ref.id, 'position');
    if (!unit || !from || !building || !at || unit.owner === building.owner) return;
    if (isHiddenUnstartedFoundation(accessor, ref.id, building.owner, unit.owner)) return;
    const size = buildingFootprint(building.buildingType);
    const distance = distanceFromBuildingFootprint(at, size, from);
    if (distance > combat.attackRange || distance < unitMinAttackRange(unit.unitType)) return;
    return { x: at.x, y: at.y, width: size.width, height: size.height };
  }

  return { getEntityHealth, getWildlifeAlive, getUnitWork, getBuildingContact };
}
