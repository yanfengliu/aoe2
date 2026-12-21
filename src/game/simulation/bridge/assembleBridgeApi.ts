import type { BuildingType } from '../types';
import { ownerConstructionCost } from './ownerCosts';
import { defaultCivilizationName } from './pureHelpers';
import type { BridgeState } from './bridgeState';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { CreateWorldResult } from './createWorldResult';
import type { GameWorld } from './pureHelpers';
import { readSharedVisionOwners } from './humanSight';
import { isBuildingHiddenFrom } from './unstartedFoundations';
import type { ResearchableTechnologyType } from '../types';

const EMPTY_SHARED_VISION_TECHS: ReadonlySet<ResearchableTechnologyType> = new Set();

import { cloneResources } from './pureHelpers';
import type { MatchState } from '../types';
import { STANDARD_STARTING_RESOURCES } from './bridgeConstants';
import { playerCivilizationsCodec,
  playerResourcesCodec,
  researchedTechnologiesCodec,
  populationCodec,
  projectilesCodec,
  monkCarriedRelicCodec,
} from './bridgeStateSerialize';
import {
  getUnitAttackFeedEntries,
  pruneUnitAttackFeed,
} from './unitAttackAnimationFeed';
import { witnessedLosses } from './buildingLoss';
import { prunePlayerHits } from './playerHitFeed';

export interface AssembleBridgeApiDeps
  extends Omit<
    CreateWorldResult,
    | 'world'
    | 'pendingCommands'
    | 'getPopulationState'
    | 'getPlayerResources'
    | 'getSharedVisionOwners'
    | 'getCarriedRelics'
    | 'isFoundationHiddenFrom'
    | 'getPlayerCivilization'
    | 'getResearchedTechnologies'
    | 'getConstructionCost'
    | 'getMatchState'
    | 'isSelected'
    | 'consumeOutOfBandRenderChange'
    | 'getSelectedEntityRefs'
    | 'selectByRefs'
    | 'getRecentUnitDeaths'
    | 'getBuildingLosses'
    | 'getRecentUnitAttacks'
    | 'getRecentPlayerHits'
    | 'getInFlightProjectiles'
  > {
  world: GameWorld;
  state: BridgeState;
  // Phase 2D: playerResources migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  matchState: MatchState;
  getHumanWonderCountdownTicks: () => number | null;
  getHumanRelicCountdownTicks: () => number | null;
  getSelectedEntityIds: () => number[];
  getSelectedEntityRefs: () => readonly import('civ-engine').EntityRef[];
  selectByRefs: (refs: readonly import('civ-engine').EntityRef[]) => boolean;
  hasOutOfBandRenderChangeRef: { current: boolean };
}

export function assembleBridgeApi(deps: AssembleBridgeApiDeps): CreateWorldResult {
  const {
    state,
    accessor,
    matchState,
    getHumanWonderCountdownTicks,
    getHumanRelicCountdownTicks,
    getSelectedEntityIds,
    getSelectedEntityRefs,
    selectByRefs,
    hasOutOfBandRenderChangeRef,
    ...rest
  } = deps;

  return {
    ...rest,
    pendingCommands: state.pendingCommands,
    getPopulationState(playerId: number) {
      return { ...(accessor.get(populationCodec).get(playerId) ?? { current: 0, cap: 0, rawSupply: 0 }) };
    },
    getPlayerResources(playerId: number) {
      return cloneResources(
        accessor.get(playerResourcesCodec).get(playerId) ?? STANDARD_STARTING_RESOURCES,
      );
    },
    // Cartography: the owners whose vision this one also sees. Empty without
    // the technology or without allies, which is every match before teams.
    getConstructionCost(playerId: number, buildingType: BuildingType) {
      return ownerConstructionCost(accessor, playerId, buildingType);
    },
    getPlayerCivilization(playerId: number) {
      return accessor.get(playerCivilizationsCodec).get(playerId)
        ?? defaultCivilizationName(playerId);
    },
    getResearchedTechnologies(playerId: number) {
      return [...(accessor.get(researchedTechnologiesCodec).get(playerId) ?? EMPTY_SHARED_VISION_TECHS)];
    },
    getSharedVisionOwners(playerId: number) {
      return readSharedVisionOwners(accessor, playerId);
    },
    getCarriedRelics: () => accessor.get(monkCarriedRelicCodec),
    isFoundationHiddenFrom(buildingId: number, viewer: number) {
      return isBuildingHiddenFrom(rest.world, accessor, buildingId, viewer);
    },
    getMatchState() {
      return {
        ...matchState,
        wonderCountdownTicks:
          matchState.outcome === 'running' ? getHumanWonderCountdownTicks() : null,
        relicCountdownTicks:
          matchState.outcome === 'running' ? getHumanRelicCountdownTicks() : null,
      };
    },
    isSelected(id: number) {
      return getSelectedEntityIds().includes(id);
    },
    consumeOutOfBandRenderChange() {
      const didChange = hasOutOfBandRenderChangeRef.current;
      hasOutOfBandRenderChangeRef.current = false;
      return didChange;
    },
    // Spec 2 (annotation-ui v0.1.5) AO-2: surface refs + select-from-refs
    // through to the public bridge API.
    getSelectedEntityRefs,
    selectByRefs,
    // v0.1.129 death feedback: raw death feed for the projector's fog filter.
    getRecentUnitDeaths() {
      return state.recentUnitDeaths;
    },
    getBuildingLosses(player, tick) {
      return witnessedLosses(state.recentBuildingLosses, player, tick);
    },
    getRecentUnitAttacks() {
      pruneUnitAttackFeed(state.unitAttackFeed, rest.world.tick);
      return getUnitAttackFeedEntries(state.unitAttackFeed);
    },
    getRecentPlayerHits() {
      prunePlayerHits(state.playerHits, rest.world.tick);
      return state.playerHits;
    },
    // Spec §10.4: shots in the air, straight from the authoritative slot — a
    // caller can never observe a projectile the simulation already resolved.
    getInFlightProjectiles() {
      return accessor.get(projectilesCodec).inFlight;
    },
  };
}
