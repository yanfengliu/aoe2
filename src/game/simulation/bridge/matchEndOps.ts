// Match-end + score pipeline. The HUD reads the Wonder / Relic countdown
// ticks per tick; the win-condition resolver calls finalizeMatchEnd to
// freeze the outcome + score once a win condition fires. Conquest presence
// and the relic-holding aggregate share the same bridge side maps as the
// rest of the match-end surface, so the factory closes over them here
// instead of duplicating the side-map ownership in createWorld.

import type {
  BuildingComponent,
  MatchState,
  ResourceComponent,
  WinCondition,
} from '../types';
import { areAllied } from '../alliances';
import { getSurvivingOwners } from './conquestPresence';
import type { GameWorld } from './pureHelpers';
import { INDIVIDUAL_DEFEAT, NO_COUNTDOWNS, readVictoryRace, type CountdownState } from './victoryRace';
import {
  constructionStatesCodec,
  monkCarriedRelicCodec,
  playerResourcesCodec,
  playerScoreCountersCodec,
  playerTeamsCodec,
  relicCountdownsCodec,
  relicsInMonasteryCodec,
  wonderCountdownsCodec,
} from './bridgeStateSerialize';

export interface MatchEndDeps {
  world: GameWorld;
  matchState: MatchState;
  humanPlayerId: number;
  legacyReplay?: boolean;
  state: import('./bridgeState').BridgeState;
  // Phase 2D: playerScoreCounters migrated to world.state.aoe2.* via accessor.
  accessor: import('./bridgeStateAccessor').BridgeStateAccessor;
}

export interface MatchEndOps {
  // Deterministic score tally used by the HUD and by finalizeMatchEnd. Per
  // AGENTS.md "test the contract, not the code": the weights are stable
  // by design — changing them is a behavior change.
  computePlayerScore(owner: number): number;
  // Finalize the match state. Called once by the win-condition resolver
  // after a condition (conquest / wonder / relic) is satisfied; flips
  // `outcome`, clears the live countdowns, and stamps final per-owner
  // scores.
  finalizeMatchEnd(
    outcome: 'victory' | 'defeat' | 'draw',
    winCondition: WinCondition,
    summary: string,
  ): void;
  // A contributing player representing the side holding every relic, if any.
  currentRelicHoldingOwner(): number | null;
  validateLoadedCountdowns(): void;
  getMatchProjection(): Readonly<CountdownState & Pick<MatchState, 'winningPlayerIds'>>;
}

export function createMatchEndOps(deps: MatchEndDeps): MatchEndOps {
  const { world, matchState, accessor } = deps;

  function computePlayerScore(owner: number): number {
    const counters = accessor.get(playerScoreCountersCodec).get(owner) ?? {
      unitsProduced: 0,
      buildingsProduced: 0,
      resourcesGathered: 0,
      unitsKilled: 0,
      wonderCompleted: false,
    };
    let relicsHeld = 0;
    for (const [monasteryId, count] of accessor.get(relicsInMonasteryCodec).entries()) {
      const building = world.getComponent<BuildingComponent>(monasteryId, 'building');
      if (building?.owner === owner) {
        relicsHeld += count;
      }
    }
    return Math.floor(
      counters.unitsProduced * 10
      + counters.buildingsProduced * 50
      + counters.resourcesGathered * 0.02
      + relicsHeld * 50
      + counters.unitsKilled * 20
      + (counters.wonderCompleted ? 500 : 0),
    );
  }

  function finalizeMatchEnd(
    outcome: 'victory' | 'defeat' | 'draw',
    winCondition: WinCondition,
    summary: string,
  ): void {
    matchState.outcome = outcome;
    matchState.winCondition = winCondition;
    matchState.summary = summary;
    matchState.wonderCountdownTicks = null;
    matchState.relicCountdownTicks = null;
    const scores: Record<number, number> = {};
    for (const owner of accessor.get(playerResourcesCodec).keys()) {
      scores[owner] = computePlayerScore(owner);
    }
    matchState.scores = scores;
  }

  // Derive the winning seats from the finished world. A score deadline is
  // individual, and only living teammates share a conquest or timed win.
  function winningPlayers(): number[] | undefined {
    const { outcome, scores, winCondition } = matchState;
    if (outcome === 'draw') return [];
    if (winCondition === 'score') {
      if (outcome === 'victory') return [deps.humanPlayerId];
      if (!scores) return undefined;
      const top = Math.max(...Object.values(scores));
      return Object.keys(scores).map(Number).filter(owner => scores[owner] === top);
    }
    const teams = accessor.get(playerTeamsCodec);
    const living = getSurvivingOwners(world, accessor, deps.legacyReplay);
    if (winCondition === 'conquest') {
      // Personal elimination may end the human's match before any side wins.
      const first = living[0];
      if (first === undefined || living.includes(deps.humanPlayerId) !== (outcome === 'victory')) return undefined;
      return living.every(owner => areAllied(teams, owner, first)) ? living : [];
    }
    const winner = readVictoryRace(deps, 'completed').leadingCountdown;
    if (!winner || winner.kind !== winCondition) return undefined;
    if (deps.legacyReplay) return [winner.owner];
    // Earlier games broke ties by insertion order even for two enemies.
    if (outcome === 'defeat' && matchState.summary === INDIVIDUAL_DEFEAT[winner.kind]) {
      const old = readVictoryRace({ ...deps, legacyReplay: true }, 'completed').leadingCountdown;
      return old?.kind === winCondition ? [old.owner] : undefined;
    }
    return living.filter(owner => areAllied(teams, owner, winner.owner));
  }

  // Each world freezes on one final score snapshot. Resolve its surviving
  // seats once, so every subsequent HUD or audio read is constant time.
  let finalScores: MatchState['scores'] | undefined;
  let winningPlayerIds: readonly number[] | undefined;
  function getMatchProjection() {
    if (matchState.outcome === 'running') return readVictoryRace(deps, 'active');
    if (finalScores !== matchState.scores) {
      finalScores = matchState.scores;
      const winners = winningPlayers();
      winningPlayerIds = winners && Object.freeze(winners);
    }
    return winningPlayerIds ? { ...NO_COUNTDOWNS, winningPlayerIds } : NO_COUNTDOWNS;
  }

  function eligible(id: number, owner: number): boolean {
    return accessor.get(playerResourcesCodec).has(owner)
      && accessor.get(constructionStatesCodec).get(id)?.isComplete !== false;
  }

  // Do this once, before a paused load can display an obsolete lead.
  // Do not reinterpret the clocks of a completed match or a recording.
  function validateLoadedCountdowns(): void {
    if (matchState.outcome !== 'running') return;
    const wonders = accessor.get(wonderCountdownsCodec);
    for (const id of wonders.keys()) {
      const site = world.getComponent<BuildingComponent>(id, 'building');
      if (site?.buildingType === 'wonder' && eligible(id, site.owner)) continue;
      wonders.delete(id);
      accessor.markDirty(wonderCountdownsCodec);
    }
    const relics = accessor.get(relicCountdownsCodec);
    if (!relics.size) return;
    const holder = currentRelicHoldingOwner();
    for (const owner of relics.keys()) {
      if (owner === holder) continue;
      relics.delete(owner);
      accessor.markDirty(relicCountdownsCodec);
    }
  }

  function currentRelicHoldingOwner(): number | null {
    // Even a single relic on the ground or in transit breaks the streak.
    const deposits = accessor.get(relicsInMonasteryCodec);
    if (deposits.size === 0 || accessor.get(monkCarriedRelicCodec).size > 0) return null;
    for (const id of world.query('resource')) {
      const resource = world.getComponent<ResourceComponent>(id, 'resource');
      if (resource?.resourceType === 'relic') return null;
    }
    // Keep the existing owner-keyed save format and fixture overrides. Pick
    // the lowest *contributor*, independent of team id and deposit order.
    const teams = accessor.get(playerTeamsCodec);
    let holder: number | null = null;
    for (const [monasteryId, count] of deposits) {
      if (count <= 0) continue;
      const building = world.getComponent<BuildingComponent>(monasteryId, 'building');
      if (building?.buildingType !== 'monastery') return null;
      const owner = building.owner;
      if (!deps.legacyReplay && !eligible(monasteryId, owner)) return null;
      if (holder === null) holder = owner;
      if (holder === owner) continue;
      if (deps.legacyReplay || !areAllied(teams, holder, owner)) return null;
      holder = Math.min(holder, owner);
    }
    return holder;
  }

  return {
    computePlayerScore,
    finalizeMatchEnd,
    currentRelicHoldingOwner,
    validateLoadedCountdowns,
    getMatchProjection,
  };
}
