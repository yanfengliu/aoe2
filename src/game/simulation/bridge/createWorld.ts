import {
  World,
  createTileGrid,
  type EntityRef,
  type Position,
} from 'civ-engine';

import {
  rebuildTileGridFromWorld,
  type GameEvents,
  type GameCommands,
  type GameComponents,
  type GameWorld,
} from './pureHelpers';
import {
  createBridgeHelpers,
  createCommandRejectionQueue,
} from './bridgeHelpers';
import { assembleBridgeApi } from './assembleBridgeApi';
import { createBridgeState } from './bridgeState';
import { BridgeStateAccessor } from './bridgeStateAccessor';
import { registerComponentTypes } from './scenarioSeedOps';
import type { LayeredVisibilityMap } from './layeredVisibilityMap';
import { wireBridgeOps } from './wireBridgeOps';
import { initializeResourceOccupations } from '../resourceWorkerCounts';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  TPS,
  createPrototypeScenario,
  type PrototypeScenario,
} from '../prototypeScenario';
import { fixedScoreTimerLength } from '../fixtures/scoreTimer';
import type { SaveBlob } from '../saveSchema';
import { createWorldOccupancy } from '../worldOccupancy';
import { civDenies } from '../civTechTree';
import type { BuildableBuildingType, MatchState } from '../types';
import { populationCodec, TIER_3_SLOTS } from './bridgeStateSerialize';
import {
  hydrateUnitAttacks,
  initializeUnitAttackFeed,
  MAX_ATTACK_PLAYER_ID,
} from './unitAttackAnimationFeed';

export type { CreateWorldResult } from './createWorldResult';
import type { CreateWorldResult } from './createWorldResult';

export interface CreateWorldOptions {
  disableAiForOwners?: ReadonlySet<number>;
  forceAiForOwners?: ReadonlySet<number>;
  /** Coverage lab (CreateSimulationBridgeOptions): the AI never attacks. */
  disableAiAttacks?: boolean;
  /** All setup maps use the size ladder for 2–8 players (default 2).
   *  Fixed scenarios determine their own seats. */
  playerCount?: number;
  /** The scenario to build the world from, when the caller has already built
   *  it — the visibility map is sized from the same scenario, so it has to be
   *  the SAME one rather than a second generation of the same seed. */
  scenario?: PrototypeScenario;
  /** Live presentation hook. Runs at the end of output, before diff delivery. */
  prepareRender?: () => void;
  /** Absolute score deadline in simulation ticks, including on resume (§4.3). */
  gameLength?: number;
  legacyHumanQueue?: boolean;
  legacyMatchRules?: boolean;
  // Civ selection (?civ=): override the freshly-built scenario start's
  // civilization for the listed owners. Closure-local; the value flows into the
  // persisted playerCivilizations map via the normal seed path.
  civilizationsByOwner?: ReadonlyMap<number, string>;
  /** §4.6 AI difficulty for every AI seat (absent = standard). */
  difficulty?: import('../ai').DifficultyLevel;
  victory?: 'standard' | 'conquest-only';
  resourcePreset?: import('../matchOptions').ResourcePreset;
  populationCap?: number;
  /** Which side each owner is on (?teams=). Absent means a free-for-all. */
  teamsByOwner?: ReadonlyMap<number, number>;
}

export function createWorld(
  seed: string,
  visibility: LayeredVisibilityMap,
  savedGame: SaveBlob | undefined,
  systemMode: 'live' | 'replay' = 'live',
  options: CreateWorldOptions = {},
): CreateWorldResult {
  // World.deserialize preserves entity ids + generations and restores
  // every component store, so EntityRefs captured by saved side maps
  // still resolve. We MUST skip registerComponent below in that branch
  // because duplicate registration throws.
  // The scenario is built FIRST because it decides how big the world is:
  // §4's size ladder grows the map with the player count, so a six-player
  // skirmish needs a grid the two-player constants cannot describe. A load
  // takes its dimensions from the snapshot instead, which already carries
  // whatever size the match was saved at.
  const freshScenario = savedGame
    ? null
    : options.scenario ?? createPrototypeScenario(seed, options.playerCount);
  const gridWidth = freshScenario?.width ?? MAP_WIDTH;
  const gridHeight = freshScenario?.height ?? MAP_HEIGHT;
  const world: GameWorld = savedGame
    ? World.deserialize<GameEvents, GameCommands, GameComponents>(savedGame.worldSnapshot)
    : new World<GameEvents, GameCommands, GameComponents>({
        gridWidth,
        gridHeight,
        tps: TPS,
        seed,
      });
  const worldOccupancy = createWorldOccupancy(
    savedGame ? world.grid.width : gridWidth,
    savedGame ? world.grid.height : gridHeight,
  );
  worldOccupancy.attachWorld(world);

  const state = createBridgeState();
  const accessor = new BridgeStateAccessor(() => world);
  const populations = accessor.get(populationCodec);
  const validAttackPlayerIds = new Set<number>();
  for (let playerId = 1; playerId <= MAX_ATTACK_PLAYER_ID; playerId += 1) {
    if (populations.has(playerId)) validAttackPlayerIds.add(playerId);
  }
  initializeUnitAttackFeed(
    state.unitAttackFeed,
    hydrateUnitAttacks(
      world.getState(TIER_3_SLOTS.replayUnitAttacks),
      world.tick,
      validAttackPlayerIds,
      world.grid,
    ),
    world.tick,
  );
  // Phase 2D — accessor needs to be available to bridgeHelpers (which
  // reads playerAges via accessor in ensureAiState). Constructed here
  // so subsequent ops can consume it. wireBridgeOps does NOT re-construct;
  // it receives this instance.
  const helpers = createBridgeHelpers({ world, state, accessor, markOutOfBandRenderChange });

  const matchState: MatchState = {
    outcome: 'running',
    summary: '',
    winCondition: null,
    scores: null,
    wonderCountdownTicks: null,
    relicCountdownTicks: null,
  };
  const selection: { refs: EntityRef[]; focusCell: Position | null } = {
    refs: [],
    focusCell: null,
  };
  const placementMode: { current: BuildableBuildingType | null } = { current: null };
  const isBootstrappingScenarioRef = { current: !savedGame };
  const hasOutOfBandRenderChangeRef = { current: false };
  const { enqueueRejection, consumeCommandRejection } = createCommandRejectionQueue();

  function markOutOfBandRenderChange(): void {
    hasOutOfBandRenderChangeRef.current = true;
  }

  if (!savedGame) {
    registerComponentTypes(world);
  }
  initializeResourceOccupations(world, systemMode);

  // V4-8: scenario generation is only consumed by the fresh-bootstrap
  // path; on save-load it's discarded. Skip the procedural map build to
  // avoid wasted CPU on every load.
  const scenario = freshScenario;
  // LLM-agent harness: ?disableAi=2,3 plumbs through createSimulationBridge
  // → here. We toggle the existing PlayerStartSpec.disableAi flag so the
  // existing aiStates.has(owner) gate (aiSystem + autoAggressionSystem)
  // skips those owners. Closure-local — never enters world.state.
  if (scenario && options.disableAiForOwners && options.disableAiForOwners.size > 0) {
    for (const start of scenario.starts) {
      if (options.disableAiForOwners.has(start.owner)) {
        start.disableAi = true;
      }
    }
  }
  // Headless AI-vs-AI harness: force an AI onto the listed owners (typically the
  // human slot) so a deterministic playtest runs a competitive match instead of
  // AI-vs-inert. Closure-local — never enters world.state; the real game never
  // sets this, so the human keeps control.
  if (scenario && options.forceAiForOwners && options.forceAiForOwners.size > 0) {
    for (const start of scenario.starts) {
      if (options.forceAiForOwners.has(start.owner)) {
        start.forceAi = true;
      }
    }
  }
  // Civ selection: ?civ=<name> → createSimulationBridge → here. Override the
  // start's civilization so the chosen civ's bonuses apply. The value already
  // enters the persisted playerCivilizations map via seedFreshScenario; this
  // just changes what that map is seeded with (closure-local, not a save field).
  if (scenario && options.civilizationsByOwner && options.civilizationsByOwner.size > 0) {
    for (const start of scenario.starts) {
      const civ = options.civilizationsByOwner.get(start.owner);
      if (civ !== undefined) {
        start.civilization = civ;
      }
    }
  }
  // Mesoamerican starts (spec §11.1): a civilization whose tree denies the
  // Scout line begins with an Eagle Warrior instead — DE gives them an Eagle
  // Scout, and the Eagle Warrior is this roster's stand-in for that slot.
  // After the civ override above, so a ?civ= choice changes the opening unit.
  if (scenario) {
    for (const spawn of scenario.spawns) {
      if (spawn.kind !== 'scout' || spawn.owner === null) continue;
      const owner = spawn.owner;
      const civ = scenario.starts.find((start) => start.owner === owner)?.civilization;
      if (civDenies(civ, 'scout')) spawn.kind = 'eagle-warrior';
    }
  }
  // Team selection: ?teams=1,1,2 → createSimulationBridge → here. Same shape
  // as the civ override above: it changes what seedFreshScenario seeds the
  // persisted playerTeams map with, rather than being a save field itself.
  if (scenario && options.teamsByOwner && options.teamsByOwner.size > 0) {
    for (const start of scenario.starts) {
      const team = options.teamsByOwner.get(start.owner);
      if (team !== undefined) {
        start.team = team;
      }
    }
  }
  // When loading a save, the deserialized world already has every tile
  // entity (deserialize preserves entity ids), so rebuild the lookup
  // grid instead of allocating a fresh set of tile entities.
  const tiles: number[][] = savedGame
    ? rebuildTileGridFromWorld(world)
    // createTileGrid's signature uses default `World` generics (Record<string, never>
    // for events/commands). Our GameWorld carries the GameCommands surface which
    // doesn't structurally fit `Record<string, never>`. Cast through `unknown`
    // since createTileGrid only reads world.grid + creates entities — doesn't
    // touch the command map.
    : createTileGrid(world as unknown as World);

  // A replay may come from a pre-fix save with no timer. Its recorded
  // systems decide whether to use the fixture default (replayScoreTimer).
  const defaultLength = scenario?.gameLength
    ?? (savedGame && systemMode === 'live' ? fixedScoreTimerLength(seed) : undefined);

  const ops = wireBridgeOps({
    world,
    systemMode,
    state,
    accessor,
    visibility,
    matchState,
    savedGame,
    scenario,
    worldOccupancy,
    tiles,
    selection,
    placementMode,
    isBootstrappingScenarioRef,
    // §4.6 AI difficulty: the option overrides the standard default for every
    // AI seat the scenario itself does not pin.
    difficulty: options.difficulty,
    disableAiAttacks: options.disableAiAttacks,
    prepareRender: options.prepareRender,
    gameLength: options.gameLength ?? defaultLength,
    legacyHumanQueue: options.legacyHumanQueue, legacyMatchRules: options.legacyMatchRules,
    victory: options.victory,
    resourcePreset: options.resourcePreset,
    populationCap: options.populationCap,
    ensurePlayerScoreCounters: helpers.ensurePlayerScoreCounters,
    ensureAiState: helpers.ensureAiState,
    inFlightTechSetFor: helpers.inFlightTechSetFor,
    clearUnitCommand: helpers.clearUnitCommand,
    setUnitCommand: helpers.setUnitCommand,
    getCurrentEntityId: helpers.getCurrentEntityId,
    getEntityRef: helpers.getEntityRef,
    getUnitTaskStateInternal: helpers.getUnitTaskState,
    enqueueRejection,
    markOutOfBandRenderChange,
    getSeed: () => seed,
  });

  return assembleBridgeApi({
    world,
    state,
    accessor,
    matchState,
    consumeCommandRejection,
    hasOutOfBandRenderChangeRef,
    ...ops,
  });
}
