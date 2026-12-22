import type { EntityRef, Position } from 'civ-engine';
import type { ProductionQueueEntry, ProductionReservation } from './productionTypes';
export type { ProductionQueueEntry, ProductionReservation } from './productionTypes';
export type { GarrisonRelease } from './bridge/garrisonRoster';
import type { ActivityPayload } from './activityTypes';
import type { UnitMovementPersistence } from './movementPersistenceTypes';

export type TerrainKind = 'grass' | 'forest' | 'water' | 'hill';
export type AgeType = 'dark-age' | 'feudal-age' | 'castle-age' | 'imperial-age';
// The unit roster union lives in ./unitTypes (extracted to keep this file under
// the 500-LOC budget); re-exported so existing `from './types'` imports work.
export type { TrainableUnitType, UnitType } from './unitTypes';
import type { TrainableUnitType, UnitType } from './unitTypes';
// Keep the type re-export for existing callers.
import type { ResearchableTechnologyType } from './technologyTypes';
import type { UnitStance } from './unitStance';
export type { ResearchableTechnologyType };
export type {
  ProjectedUnitAttackAnimationView,
  ProjectedUnitAttackView,
  UnitAttackParticipants,
} from './attackAnimationTypes';
export type ActionType = 'ungarrison' | 'ring-town-bell' | 'back-to-work' | 'remove-gather-point';
// The work a unit is visibly doing (spec §14.5): drives the renderer's swing
// arc. 'gathering' survives as the legacy alias no new code emits.
export type UnitActiveVerb = 'building' | 'gathering' | 'chopping' | 'mining' | 'foraging' | 'striking' | 'butchering' | 'fishing' | 'farming';
export type MarketActionType =
  | 'buy-food'
  | 'sell-food'
  | 'buy-wood'
  | 'sell-wood'
  | 'buy-stone'
  | 'sell-stone';
export type BuildableBuildingType =
  | 'town-center'
  | 'house'
  | 'mill'
  | 'lumber-camp'
  | 'mining-camp'
  | 'barracks'
  | 'watch-tower'
  // Imperial defensive tower, unlocked by the University's Bombard Tower
  // technology. Fires a cannon: 120 damage on a 6-second reload.
  | 'bombard-tower'
  | 'stable'
  | 'archery-range'
  | 'blacksmith'
  | 'market'
  | 'siege-workshop'
  | 'monastery'
  // University (Castle Age): the research home for Ballistics. Research-only —
  // it trains no units.
  | 'university'
  | 'castle'
  | 'wonder'
  // FU3: real wall buildings. Stone Wall is Feudal-Age, 1x1, HP 2000,
  // cost 5 stone — replaces the Arena map's stone-mine wall proxy.
  // Palisade Wall is its Feudal-Age cheaper cousin (HP 250, cost 2 wood).
  | 'stone-wall'
  | 'palisade-wall'
  // Gates. A wall you cannot open is a wall you have to demolish to leave, so
  // a walled base is only playable with these: a gate blocks the enemy exactly
  // as its wall does, and its owner's units walk through it. Each sits in the
  // wall line it belongs to — Palisade Gate with Palisade Wall, Gate with
  // Stone Wall (structures.csv "Gate": 30 stone, 2750 HP, Feudal).
  | 'stone-gate'
  | 'palisade-gate'
  // M1 Farms: a built Farm is a building+resource HYBRID (also in ResourceKind).
  | 'farm'
  // M5 naval: trains ships and receives fish. The only building that must be
  // placed against water (see shorePlacement.ts).
  | 'dock'
  // Dark-Age eye: 25 wood + 10 stone for a 1x1 post that sees a long way and
  // fights not at all (structures.csv "Outpost": 500 HP, line of sight 6).
  // Its whole job is to watch ground you do not hold.
  | 'outpost'
  // The naval Farm: a building+resource HYBRID like the Farm, but on WATER and
  // built by a Fishing Ship (structures.csv "Fish Trap": Dark Age, 100 wood,
  // 50 HP, "Gives 715 Food"). It is the only renewable food at sea.
  | 'fish-trap';
export type BuildingType = 'town-center' | BuildableBuildingType;
export type ResourceKind =
  | 'berry-bush'
  | 'gold-mine'
  | 'stone-mine'
  | 'boar'
  // Spec §5.6's third huntable. Unlike sheep and boar it FLEES an approaching
  // unit, which is the whole reason a player lures it with a scout instead of
  // walking villagers at it.
  | 'deer'
  | 'fish'
  | 'sheep'
  | 'wolf'
  | 'tree'
  | 'relic'
  | 'farm'; // M1 Farms: a built Farm carries a 'farm' food resource.
export type EconomyResourceKind = 'food' | 'wood' | 'gold' | 'stone';
export type GatherTaskState =
  | 'idle'
  | 'to-resource'
  | 'striking'
  | 'gathering'
  | 'to-dropoff';
export type RenderVisualVariant = 'default' | 'construction' | 'complete' | 'damaged';

export interface TerrainComponent {
  kind: TerrainKind;
  buildable: boolean;
  elevation: number;
}

export interface RenderableComponent {
  kind: 'tile' | 'unit' | 'building' | 'resource';
  layer: 'terrain' | 'resource' | 'building' | 'unit';
  tint: number;
  size: number;
  footprintWidth: number;
  footprintHeight: number;
  visualVariant: RenderVisualVariant;
}

export interface UnitComponent {
  owner: number;
  unitType: UnitType;
  /** Cosmetic last gathering occupation. Absent in older recordings. */
  resourceOccupation?: EconomyResourceKind | null;
}

export interface BuildingComponent {
  owner: number;
  buildingType: BuildingType;
}

export interface ResourceComponent {
  /** A first axe hit survives an interruption and counts for the next worker. */
  notched?: true;
  /** Only a visible tree uses this cue. Older cuts are already on the ground. */
  treeFall?: { tick: number; right: boolean };
  /** First frame after a villager strikes. Already fallen in older saves. */
  strikeTick?: number;
  /** Sheep and deer. Combat wildlife has its own life state. */
  carcass?: true;
  /** Absolute simulation tick of the next lost food. Older bodies start on load. */
  nextDecayTick?: number;
  resourceType: ResourceKind;
  amount: number;
  maxAmount: number;
  owner: number | null;
  baseOwner: number | null;
}

export type InterruptedSite =
  | { kind: 'build'; sites: EntityRef[]; helpSite?: EntityRef }
  | { kind: 'repair'; target: EntityRef };

export type ShelterJob =
  | { kind: 'gather'; target: EntityRef; delivering: boolean; automaticGather?: true }
  | { kind: 'deliver'; site?: EntityRef; then?: InterruptedSite; automaticGather?: true }
  | { kind: 'move'; target: Position; queuedTargets?: Position[] }
  | { kind: 'idle'; at: Position }
  | InterruptedSite;

export interface ShelterWork {
  readonly bell: boolean;
  readonly job?: ShelterJob;
}

export interface GathererComponent {
  // Only while heading to shelter or safely inside. Optional in older saves.
  shelter?: ShelterWork;
  // An explicit deposit names a particular building until delivery or cancellation.
  delivery?: EntityRef;
  // Villagers can deliver shore fish to a Dock as well as a Mill or Town Center.
  shoreCatch?: true;
  // The game chose the node. Its worker still keeps that job across trips.
  automaticGather?: true;
  afterDelivery?: InterruptedSite;
  desiredResource: EconomyResourceKind;
  hasExplicitGatherOrder: boolean;
  task: GatherTaskState;
  targetResourceId: number | null;
  dropOffBuildingId: number | null;
  carriedResource: EconomyResourceKind | null;
  carriedAmount: number;
  carryCapacity: number;
  gatherProgressTicks: number;
  // Earnings paid into the stockpile as the gatherer works, short of a whole
  // unit, in ten-thousandths (bridge/systems/gatherCredit.ts): a Portuguese
  // forager's wood, a Khmer farmer's food when an AI difficulty scales it.
  // Absent until first needed, and in a game saved before v0.3.255.
  creditTenThousandths?: Partial<Record<EconomyResourceKind, number>>;
}

export interface VelocityComponent {
  dx: number;
  dy: number;
}

export interface UnitTransformComponent extends UnitMovementPersistence {
  fineX: number;
  fineY: number;
  // Persist the assigned occupancy destination separately from the moving fine
  // root. Legacy schema-v2 saves omit it and receive a one-time fallback.
  occupancySlotX?: number;
  occupancySlotY?: number;
  // Preserve an authoritative no-slot result; rebuild it after numeric slots
  // so entity-id order cannot promote overflow units on load.
  occupancySlotOverflow?: true;
}

export interface VisionSourceComponent {
  playerId: number;
  radius: number;
}

export interface WanderBoundsComponent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export type {
  ProjectedWork,
  ProjectedEntityView,
  ProjectedUnitDeathView,
  ProjectedProjectileView,
  ProjectedFrameView,
  RenderState,
  DebugSnapshotReader,
} from './renderViewTypes';

export interface PlayerResources {
  food: number;
  wood: number;
  gold: number;
  stone: number;
}

export interface PopulationState {
  current: number;
  // cap = deriveCap(rawSupply); rawSupply is the honest unclamped housing sum.
  cap: number;
  rawSupply: number;
}

export type UnitTaskState = GatherTaskState | 'moving' | 'building' | 'attacking' | 'garrisoned' | 'trading';
export type UnitOrBuildingActionType = ActionType;

export interface EconomyState {
  conquest?: import('./conquest').ConquestInfo;
  ages: Record<number, AgeType>;
  playerResources: Record<number, PlayerResources>;
  population: Record<number, PopulationState>;
  villagers: Array<{
    owner: number;
    task: UnitTaskState;
    desiredResource: EconomyResourceKind;
    carriedResource: EconomyResourceKind | null;
    carriedAmount: number;
  }>;
  resources: Array<{
    id: number;
    resourceType: ResourceKind;
    amount: number;
    maxAmount: number;
    owner: number | null;
    baseOwner: number | null;
    x: number;
    y: number;
  }>;
  units: Array<{
    id: number;
    owner: number;
    unitType: UnitType;
    x: number;
    y: number;
    task: UnitTaskState;
    attackDamage: number;
    attackRange: number;
    reloadTicks: number;
    armor: number;
  }>;
  buildings: Array<{
    id: number;
    owner: number;
    buildingType: BuildingType;
    x: number;
    y: number;
    footprintWidth: number;
    footprintHeight: number;
    isComplete: boolean;
    buildProgressTicks: number;
    totalBuildTicks: number;
    populationProvided: number;
    queue: ProductionQueueEntry[];
  }>;
}

export type UnitCardOrder = 'stop' | 'patrol' | 'attack-move' | 'attack-ground' | 'unload';
export type GroundOrderKind = Exclude<UnitCardOrder, 'stop'> | 'gather-point';

export interface SelectionState {
  /** Present on a single owned producer. Null until a point is set. */
  rallyPoint?: import('./bridge/sharedTypes').RallyPoint & { resourceType?: ResourceKind; inside?: true } | null;
  selectedEntityId: number | null;
  selectedEntityIds: number[];
  selectedCount: number;
  selectedKind: 'unit' | 'building' | 'resource' | null;
  selectedEntityType: UnitType | BuildingType | ResourceKind | null;
  /** Each selected entity's own type, in `selectedEntityIds`' order (null for
   *  one that is none of these). The group panel's icons are drawn from it
   *  (work 146 M2), and since the panel redraws when its selection state
   *  changes, a member that upgrades in place redraws its icon. */
  selectedEntityTypes: Array<UnitType | BuildingType | ResourceKind | null>;
  owner: number | null;
  health: {
    current: number;
    max: number;
  } | null;
  attack: number | null;
  armor: number | null; // total melee armor, base plus upgrades (work 140)
  pierceArmor: number | null; // total pierce armor, base plus upgrades, asymmetric + included (work 140); spec §11.8
  faction: string | null;
  civ: string | null;
  inventory: string | null;
  activity: ActivityPayload | null;
  activityBreakdown: {
    entries: { label: string; count: number }[];
    overflow: number;
  } | null;
  x: number | null;
  y: number | null;
  tileX: number | null;
  tileY: number | null;
  tileEntityIndex: number | null;
  tileEntityCount: number;
  resourceAmount: number | null;
  resourceMaxAmount: number | null;
  actionOptions: UnitOrBuildingActionType[];
  garrison?: import('./bridge/garrisonRoster').GarrisonRoster;
  unitOrders?: UnitCardOrder[];
  dropRelic?: true;
  dropOff?: 'loaded' | 'empty' | 'unavailable';
  // Highlight a stance only when the selected units share it.
  stanceOptions: UnitStance[];
  stance: UnitStance | null;
  formationOptions: import('./unitFormation').UnitFormation[];
  /** The whole selection's formation, or null when it disagrees. */
  formation: import('./unitFormation').UnitFormation | null;
  buildOptions: BuildableBuildingType[];
  marketOptions: MarketActionType[];
  trainOptions: TrainableUnitType[];
  visibleResearchOptions: ResearchableTechnologyType[];
  researchOptions: ResearchableTechnologyType[];
  /** Why each command the card is about to draw cannot be used right now.
   *  Only the blocked ones appear; a command missing from this list is one
   *  nothing is currently wrong with. The HUD hangs each reason on the
   *  matching control, so a refusal explains itself where the player is
   *  looking rather than only after a click (and a DISABLED control, which
   *  cannot be clicked at all, has no other way to say anything). */
  unavailableCommands: UnavailableCommand[];
  /** What each train, research, build or Market command on the card costs the
   *  human right now — from the per-owner seam the charge itself reads
   *  (bridge/ownerCosts), so a quoted price is the price the click takes. */
  commandCosts: CommandCost[];
  queue: ProductionQueueEntry[];
  /** Reserved slots from accepted input awaiting the next tick. View only. */
  pendingProduction?: ProductionReservation[];
  /** Derived when viewing a recording made before queues had a limit. */
  uncappedProduction?: boolean;
  placementMode: BuildableBuildingType | null;
}

/** One drawn command's price. `kind`-`id` is the HUD's `data-command` hook. */
export type CommandCost =
  | { kind: 'research' | 'train' | 'build'; id: string; cost: Partial<PlayerResources> }
  | { kind: 'market'; id: MarketActionType; cost: Partial<PlayerResources>; receive: Partial<PlayerResources> };

/** One blocked command and the thing it is missing. `kind`-`id` is the
 *  HUD's own `data-command` hook ("research-feudal-age", "build-house"). */
export interface UnavailableCommand {
  kind: 'research' | 'train' | 'build' | 'market';
  id: string;
  /** One short sentence naming what is missing — never a bare refusal. */
  reason: string;
}

export interface PlacementPreviewState {
  active: boolean;
  buildingType: BuildableBuildingType;
  cellX: number;
  cellY: number;
  width: number;
  height: number;
  isValid: boolean;
}

export interface EngineHaltDetails {
  tick: number;
  phase: string;
  code: string;
  systemName: string | null;
  message: string;
}

export interface HudState {
  tick: number;
  entityCount: number;
  visibleEntities: number;
  visibleCells: number;
  exploredCells: number;
  tickDurationMs: number;
  fpsTarget: number;
  worldSize: string;
  seed: string;
  currentAge: AgeType;
  playerResources: PlayerResources;
  population: PopulationState;
  matchState: MatchState;
  engineHalted: EngineHaltDetails | null;
  resourceWorkers: Record<EconomyResourceKind, number>;
}

// Slice 11: debug-overlay snapshot. Each field populated so the HUD can safely
// downsample modes it hasn't activated. Coordinates in cell space (x, y in [0, MAP_WIDTH/HEIGHT)).
export interface SimulationDebugSnapshot {
  unitTraffic?: import('./renderViewTypes').UnitTrafficSample;
  tick: number;
  pendingHumanCommands: number;
  pendingSystemCommands: number;
  tickDurationMs: number;
  entityCount: number;
  unitPaths: Array<{
    id: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    commandType: 'move' | 'attack-move' | 'attack-ground' | 'build' | 'attack' | 'repair' | 'garrison' | 'trade';
  }>;
  aiSummaries: Array<{
    owner: number;
    difficulty: string;
    plan: string;
    villagerTargets: Partial<Record<string, number>>;
    attackGroupSize: number;
  }>;
  // Slice 12 Task D: per-unit probe for the "coarse-vs-fine" debug overlay.
  // `coarseX/Y` is the integer simulation cell; `fineX/Y` the interpolated
  // render position (whole-cell units); the scene draws coarse → fine.
  coarseVsFine: Array<{
    id: number;
    coarseX: number;
    coarseY: number;
    fineX: number;
    fineY: number;
  }>;
  /** Drop-off field builds, hits and build time, plus scans and reuse of
   *  eligible buildings. Source counts include empty lists. */
  walkFields?: { computed: number; served: number; computeMs: number; sourceScans: number; sourceReuses: number };
  /** Optional builderReachability.ts counters for flood fills, queries
   *  answered and wall time measured by the fills' own timer. */
  builderReach?: { computed: number; served: number; computeMs: number };
  /** The same for the player's explored-ground labelling (placementKnowledge.ts),
   *  built at most once a tick however often the preview asks. */
  placementKnowledge?: { computed: number; served: number; computeMs: number };
  /** The AI site search's cost and refusals (aiSitePlacement.ts): how many
   *  seal-guard floods it ran, how many open anchors the guard refused for
   *  severing ground, how many searches found no site at all, and the wall
   *  time spent — the search's OWN timer. Absent on a bridge with none wired. */
  aiSitePlacement?: {
    floods: number;
    refusedByGuard: number;
    nullSearches: number;
    computeMs: number;
  };
}

export type WinCondition = 'conquest' | 'wonder' | 'relic' | 'score';

export interface MatchState {
  outcome: 'running' | 'victory' | 'defeat' | 'draw';
  summary: string;
  // Populated when `outcome !== 'running'`. Null while the match is live.
  winCondition: WinCondition | null;
  // Per-owner score snapshot at match end (ownerId -> total); null while live.
  scores: Record<number, number> | null;
  // Personal clocks remain separate from the earliest deadline across all sides.
  wonderCountdownTicks: number | null;
  relicCountdownTicks: number | null;
  // Derived by the bridge on read. Never part of the persisted match state.
  leadingCountdown?: import('./victoryCountdown').VictoryCountdown | null;
  // Absent in live play. Empty for a draw or defeat before a sole side wins.
  winningPlayerIds?: readonly number[];
}
