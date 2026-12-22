import { areAllied } from '../alliances';
import type { BuildingComponent } from '../types';
import type { VictoryCountdown } from '../victoryCountdown';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  matchSettingsCodec, playerTeamsCodec, relicCountdownsCodec, wonderCountdownsCodec,
} from './bridgeStateSerialize';
import type { RelicCountdownEntry, WonderCountdownEntry } from './countdownTypes';
import type { GameWorld } from './pureHelpers';

interface RaceDeps {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  humanPlayerId: number;
  legacyReplay?: boolean;
}

export interface CountdownState {
  wonderCountdownTicks: number | null;
  relicCountdownTicks: number | null;
  leadingCountdown: VictoryCountdown | null;
}

export const NO_COUNTDOWNS: Readonly<CountdownState> = {
  wonderCountdownTicks: null, relicCountdownTicks: null, leadingCountdown: null,
};

const PRIORITY = { self: 0, ally: 1, enemy: 2 };

// Finished individual games saved this wording before the team rule
// existed. It also identifies which tie rule to use on those old saves.
export const INDIVIDUAL_DEFEAT = {
  wonder: 'Wonder Defeat: an enemy Wonder endured the countdown.',
  relic: 'Relic Defeat: an opponent held every relic for the full countdown.',
} as const;

// On the same tick a Wonder beats a relic set. Among Wonders prefer the
// human, then an ally, then an opponent. Before allied victories only the
// human broke a tie, and all other ties kept the first Wonder inserted.
function winsTie(candidate: VictoryCountdown, first: VictoryCountdown, legacyReplay = false): boolean {
  if (candidate.kind !== first.kind) return candidate.kind === 'wonder';
  if (candidate.relation !== first.relation) return PRIORITY[candidate.relation] < PRIORITY[first.relation];
  return !legacyReplay && candidate.owner < first.owner;
}

/** Compare exact ticks, never the rounded time shown on screen. Completed
 *  clocks use their completion tick even if the save contains several zeros. */
export function readVictoryRace(deps: RaceDeps, phase: 'active' | 'completed'): Readonly<CountdownState> {
  const { world, accessor, humanPlayerId, legacyReplay } = deps;
  if (accessor.get(matchSettingsCodec).conquestOnly) return NO_COUNTDOWNS;
  const wonders = accessor.get(wonderCountdownsCodec);
  const relics = accessor.get(relicCountdownsCodec);
  if (!wonders.size && !relics.size) return NO_COUNTDOWNS;
  const teams = accessor.get(playerTeamsCodec);
  const state = { ...NO_COUNTDOWNS };
  let earliest = Infinity;

  function consider(kind: VictoryCountdown['kind'], owner: number, entry: WonderCountdownEntry | RelicCountdownEntry) {
    const deadline = phase === 'completed' ? entry.lastCompletedTick : entry.remainingTicks;
    if (deadline === null) return;
    const relation = owner === humanPlayerId ? 'self'
      : !legacyReplay && areAllied(teams, humanPlayerId, owner) ? 'ally' : 'enemy';
    if (relation === 'self' && phase === 'active') {
      const key = kind === 'wonder' ? 'wonderCountdownTicks' : 'relicCountdownTicks';
      state[key] = Math.min(state[key] ?? Infinity, deadline);
    }
    if (deadline > earliest) return;
    const candidate = { kind, owner, relation, remainingTicks: entry.remainingTicks } satisfies VictoryCountdown;
    if (deadline === earliest && state.leadingCountdown && !winsTie(candidate, state.leadingCountdown, legacyReplay)) return;
    state.leadingCountdown = candidate;
    earliest = deadline;
  }

  for (const [id, entry] of wonders) {
    if ((entry.lastCompletedTick === null) !== (phase === 'active')) continue;
    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (building?.buildingType === 'wonder') consider('wonder', building.owner, entry);
  }
  for (const [owner, entry] of relics) {
    if ((entry.lastCompletedTick === null) !== (phase === 'active')) continue;
    consider('relic', owner, entry);
  }
  return state;
}
