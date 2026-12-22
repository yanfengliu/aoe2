// The selection panel's lines about ONE selected entity: whose it is (faction
// and civilization) and what it holds (inventory), plus the state of an empty
// selection. Split by role from `selectionStateOps.ts` (work 142 M2b-2), which
// assembles the whole state; pure reads over the bridge's side maps.

import type {
  BuildableBuildingType,
  BuildingComponent,
  GathererComponent,
  ResourceComponent,
  SelectionState,
  UnitComponent,
} from '../types';
import {
  defaultCivilizationName,
  economyResourceLabel,
  factionName,
  inventoryResourceName,
  type GameWorld,
} from './pureHelpers';
import { buildingGarrisonCapacity, productionCapacity } from '../prototypeBuildingRules';
import {
  garrisonedByBuildingCodec,
  playerCivilizationsCodec,
  researchedTechnologiesCodec,
} from './bridgeStateSerialize';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { transportCapacity } from '../transportShip';
import { EMPTY_TECH_SET } from '../economyTechEffects';

const FACTIONLESS_NATURAL_RESOURCES: ReadonlySet<ResourceComponent['resourceType']> = new Set([
  'berry-bush',
  'gold-mine',
  'stone-mine',
  'tree',
  'relic',
]);

// An ally's unit or building reads "Ally", not "Enemy": shared sight puts
// the ally's whole base on screen, one click away (register 2026-09-24).
export function selectionFactionName(
  owner: number | null,
  resource: ResourceComponent | null,
  isAlly: (owner: number) => boolean,
): string | null {
  if (resource && FACTIONLESS_NATURAL_RESOURCES.has(resource.resourceType)) return null;
  const faction = factionName(owner);
  return faction === 'Enemy' && owner !== null && isAlly(owner) ? 'Ally' : faction;
}

export function selectionCiv(
  accessor: BridgeStateAccessor,
  owner: number | null,
  kind: SelectionState['selectedKind'],
): string | null {
  if (kind === 'resource' || owner === null) {
    return null;
  }
  return accessor.get(playerCivilizationsCodec).get(owner) ?? defaultCivilizationName(owner);
}

export function selectionInventory(
  world: GameWorld,
  accessor: BridgeStateAccessor,
  id: number,
  unit: UnitComponent | undefined,
  building: BuildingComponent | undefined,
  resource: ResourceComponent | undefined,
): string | null {
  if (resource) {
    if (resource.resourceType === 'wolf') {
      return null;
    }
    if (resource.resourceType === 'relic') {
      return 'Deposit in a Monastery for gold';
    }
    return `${resource.amount} / ${resource.maxAmount} ${inventoryResourceName(resource.resourceType)} remaining`;
  }

  if (unit) {
    // A transport's cargo is its inventory. Without this the number is
    // invisible, which matters more now that Careening and Dry Dock raise the
    // capacity: a player cannot see what a technology bought them.
    if (unit.unitType === 'transport-ship') {
      const aboard = accessor.get(garrisonedByBuildingCodec).get(id)?.length ?? 0;
      const techs = accessor.get(researchedTechnologiesCodec).get(unit.owner) ?? EMPTY_TECH_SET;
      return `${aboard} / ${transportCapacity(techs)} aboard`;
    }
    const gatherer = world.getComponent<GathererComponent>(id, 'gatherer');
    if (!gatherer) {
      return null;
    }
    if (!gatherer.carriedResource || gatherer.carriedAmount <= 0) {
      return 'Empty';
    }
    return `${gatherer.carriedAmount} ${economyResourceLabel(gatherer.carriedResource)}`;
  }

  if (building) {
    const civ = accessor.get(playerCivilizationsCodec).get(building.owner);
    const count = accessor.get(garrisonedByBuildingCodec).get(id)?.length ?? 0;
    const capacity = count
      ? productionCapacity(building.buildingType, civ)
      : buildingGarrisonCapacity(building.buildingType, civ);
    return capacity ? `${count} / ${capacity} garrisoned` : null;
  }

  return null;
}

// Sight can change between a click and a read. Keep the generation-safe
// references for a return visit. Even one hidden member would disclose
// its activity and health in the group summary.
export function visibleSelection(
  selection: SelectionState,
  visible: (id: number) => boolean,
  liveOwner?: number,
): SelectionState {
  for (const id of selection.selectedEntityIds) {
    if (!visible(id)) return emptySelectionState(selection.placementMode);
  }
  // Scouting reveals the building, without reporting what is training
  // inside. A recording can inspect a visible producer's orders.
  if (liveOwner !== undefined && selection.owner !== liveOwner && selection.queue.length > 0) {
    return { ...selection, queue: [] };
  }
  return selection;
}

/** The state of an empty selection: nothing selected, nothing offered. */
export function emptySelectionState(placementMode: BuildableBuildingType | null): SelectionState {
  return {
    selectedEntityId: null,
    selectedEntityIds: [],
    selectedCount: 0,
    selectedKind: null,
    selectedEntityType: null,
    selectedEntityTypes: [],
    owner: null,
    health: null,
    attack: null,
    armor: null,
    pierceArmor: null,
    faction: null,
    civ: null,
    inventory: null,
    activity: null,
    activityBreakdown: null,
    x: null,
    y: null,
    tileX: null,
    tileY: null,
    tileEntityIndex: null,
    tileEntityCount: 0,
    resourceAmount: null,
    resourceMaxAmount: null,
    actionOptions: [],
    stanceOptions: [],
    formationOptions: [],
    formation: null,
    stance: null,
    buildOptions: [],
    marketOptions: [],
    trainOptions: [],
    visibleResearchOptions: [],
    researchOptions: [],
    unavailableCommands: [],
    commandCosts: [],
    queue: [],
    placementMode,
  };
}
