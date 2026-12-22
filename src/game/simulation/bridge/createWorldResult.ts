import type { EntityRef } from 'civ-engine';

import type {
  ActionType, GarrisonRelease,
  AgeType,
  BuildableBuildingType,
  EconomyState,
  MarketActionType,
  MatchState,
  PlacementPreviewState,
  PlayerResources,
  PopulationState,
  ProjectedEntityView,
  ResearchableTechnologyType,
  SelectionState,
  DebugSnapshotReader,
  TrainableUnitType,
  UnitType,
} from '../types';
import type { Position } from 'civ-engine';
import type { SaveBlob } from '../saveSchema';
import type { GameWorld } from './pureHelpers';
import type { PendingCommandsQueue } from '../dispatcher';
import type { AgentBuildingOptions } from './buildingOptionsOps';

export interface CreateWorldResult {
  world: GameWorld;
  // Phase 1A: AI intention queue handle exposed so createSimulationBridge's
  // tick loop can call drainPendingCommands(world, pendingCommands) before
  // each tick. Same reference held internally by AI-decision systems.
  pendingCommands: PendingCommandsQueue;
  humanCommands: ReturnType<typeof import('./humanCommandBoundary').createHumanCommandBoundary>;
  isMatchRunning(): boolean;
  saveGame: () => SaveBlob;
  getEconomyState: () => EconomyState;
  getPopulationState: (playerId: number) => PopulationState;
  getPlayerAge: (playerId: number) => AgeType;
  getPlayerResources: (playerId: number) => PlayerResources;
  /** Owners whose vision this player also sees — Cartography's allies. */
  getSharedVisionOwners: (playerId: number) => number[];
  getCarriedRelics: () => ReadonlyMap<number, number>;
  /** Whether `viewer` is kept from knowing this building exists: an enemy's
   *  foundation nobody has started building (unstartedFoundations.ts). */
  isFoundationHiddenFrom: (buildingId: number, viewer: number) => boolean;
  getPlayerCivilization: (playerId: number) => string;
  /** Every technology the owner has researched, for the coverage census. */
  getResearchedTechnologies: (playerId: number) => readonly import('../types').ResearchableTechnologyType[];
  getConstructionCost: (
    playerId: number,
    buildingType: import('../types').BuildingType,
  ) => Partial<import('../types').PlayerResources>;
  getMatchState: () => MatchState;
  getSelectionState: () => SelectionState;
  getPlacementPreview: (x: number, y: number) => PlacementPreviewState | null;
  /** Debug read: the path search's own passability predicate (cellPassability.ts). */
  isCellPassableForUnit: (unitId: number, x: number, y: number) => boolean;
  // agent-affordances B/C: agent-snapshot read surfaces (per-building
  // research/train options with locked reasons; fog-gated open-anchor
  // search near a point for the given owner).
  getAgentBuildingOptions: (ownerId: number) => AgentBuildingOptions;
  findOpenPlacementAnchorsNear: (
    ownerId: number,
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    max: number,
  ) => Position[];
  getEntityHealth: (id: number) => import('./entityReadProbes').ProjectedHealth | null;
  getWildlifeAlive: (id: number) => boolean | undefined;
  getBuildingContact: (id: number) => import('./entityReadProbes').BuildingContact | undefined;
  getUnitWork: (id: number, localOwner?: number) => import('../types').ProjectedWork | undefined;
  // v0.1.129 death feedback: raw (un-fog-filtered) death feed for the render
  // projector, which applies the per-player fog filter in projectFrame.
  getBuildingLosses: (player: number, tick: number) => import('../renderViewTypes').ProjectedBuildingLossView[] | undefined;
  getRecentUnitDeaths: () => readonly import('../types').ProjectedUnitDeathView[];
  getRecentUnitAttacks: () => readonly import('../types').ProjectedUnitAttackView[];
  getRecentPlayerHits: () => readonly import('./playerHitFeed').PlayerHitView[];
  getInFlightProjectiles: () => readonly import('./projectileTypes').ProjectileState[];
  selectEntityAtCell: (x: number, y: number) => boolean;
  selectEntityById: (id: number) => boolean;
  selectOwnedUnitsByTypeInRect: (
    unitType: UnitType | 'sheep',
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
  ) => boolean;
  filterSelectableUnitIds: (ids: number[]) => number[];
  selectUnitsByIds: (ids: number[]) => boolean;
  addUnitsToSelection: (ids: number[]) => boolean;
  removeFromSelection: (ids: number[]) => boolean;
  selectUnitsInBox: (minX: number, minY: number, maxX: number, maxY: number) => boolean;
  // Spec 2 (annotation-ui v0.1.5) AO-2: selection refs (with generation)
  // and select-from-refs entry point — exposed so the AnnotationController
  // can resolve the current selection to MarkerRefs.entities preserving
  // generation, and so MarkerListPanel row clicks can pass refs back through.
  getSelectedEntityRefs: () => readonly EntityRef[];
  selectByRefs: (refs: readonly EntityRef[]) => boolean;
  clearSelection: () => void;
  issueContextCommand: (x: number, y: number, garrison?: boolean, queue?: boolean) => boolean;
  issueContextCommandAtEntity: (entityId: number, garrison?: boolean, forceAttack?: boolean, queue?: boolean) => boolean;
  getUnitRecallIds: import('../simulationBridgeTypes').SimulationBridge['getUnitRecallIds'];
  countIdleVillagers: () => number;
  countIdleMilitary: () => number;
  selectNextIdleMilitary: () => boolean;
  assignControlGroup: (group: number) => boolean;
  appendControlGroupToSelection: (group: number) => boolean;
  ungroupSelection: () => boolean;
  recallControlGroup: (group: number) => boolean;
  selectNextIdleVillager: () => boolean;
  issueMoveCommand: (x: number, y: number, options?: { queue?: boolean }) => boolean;
  issueAction: (actionType: ActionType, release?: GarrisonRelease) => boolean;
  setSelectionStance: (stance: import('../unitStance').UnitStance) => boolean;
  issueDropOffResources: () => boolean;
  issueDropRelic: () => boolean;
  issueStop: () => boolean;
  issueSeekShelter: () => boolean;
  setSelectionFormation: (
    formation: import('../unitFormation').UnitFormation,
  ) => boolean;
  issueAttackMoveCommand: (x: number, y: number) => boolean;
  issueAttackGroundCommand: (x: number, y: number) => boolean;
  issuePatrolCommand: (x: number, y: number) => boolean;
  queueTrainUnit: (unitType: TrainableUnitType, batch?: boolean) => boolean;
  queueResearch: (technologyType: ResearchableTechnologyType) => boolean;
  issueMarketAction: (actionType: MarketActionType) => boolean;
  // Tribute (spec §6.8): the human sends `amount` of a resource to another
  // player, paying the fee their researched set implies on top.
  sendTribute: (
    toPlayerId: number,
    resource: import('../types').EconomyResourceKind,
    amount: number,
  ) => boolean;
  /** Every other player the human could tribute to, for the command card. */
  listTributeTargets: () => number[];
  humanTributeFeeRate: () => number;
  beginBuildingPlacement: (buildingType: BuildableBuildingType) => boolean;
  confirmBuildingPlacement: (x: number, y: number, options?: { queue?: boolean }) => boolean;
  isSelected: (id: number) => boolean;
  consumeOutOfBandRenderChange: () => boolean;
  consumeCommandRejection: () => string | null;
  getDebugSnapshot: DebugSnapshotReader;
  getFogMemoryEntities: (liveEntityIds: import('./fogMemoryOps').EntityIdLookup) => ProjectedEntityView[];
  getHumanFogMemorySize: () => number;
}
