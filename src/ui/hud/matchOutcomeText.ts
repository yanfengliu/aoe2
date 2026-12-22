import { formatTickLimit } from '../../game/simulation/matchTime';
import { TPS } from '../../game/simulation/prototypeScenario';
import type { MatchState, WinCondition } from '../../game/simulation/types';

// The words a finished match is announced with. Both end-of-match surfaces —
// the footer record (`postGameSummary`) and the result overlay
// (`matchResultOverlay`) — build their text here so neither can say a
// different thing about the same match.
//
// Before this module the HUD's only label came from `winCondition` alone, so
// "Conquest Victory" was printed to the player who had just LOST by conquest:
// `matchState.outcome` sat correct and unrendered in the same object. Every
// function here therefore takes the outcome, and there is no way to format the
// condition without it.

export type FinishedOutcome = Exclude<MatchState['outcome'], 'running'>;

const OUTCOME_WORD: Record<FinishedOutcome, string> = {
  victory: 'Victory',
  defeat: 'Defeat',
  draw: 'Draw',
};

const CONDITION_WORD: Record<WinCondition, string> = {
  conquest: 'Conquest',
  wonder: 'Wonder',
  relic: 'Relic',
  score: 'Score',
};

export function isFinished(outcome: MatchState['outcome']): outcome is FinishedOutcome {
  return outcome !== 'running';
}

/** The one word the player scans for: Victory, Defeat or Draw. */
export function formatOutcomeHeadline(outcome: FinishedOutcome): string {
  return OUTCOME_WORD[outcome];
}

/** How the match was decided AND which way it went — "Conquest Defeat". */
export function formatWinConditionLabel(
  winCondition: MatchState['winCondition'],
  outcome: MatchState['outcome'],
): string {
  if (winCondition === null || !isFinished(outcome)) {
    return '';
  }
  return `${CONDITION_WORD[winCondition]} ${OUTCOME_WORD[outcome]}`;
}

/** A separate reason beside the headline, only for a finished result. */
export function resultCondition(match: MatchState): string {
  return isFinished(match.outcome) && match.winCondition ? CONDITION_WORD[match.winCondition] : '';
}

// The original message remains in the simulation, saves and replay checks.
// Shorten only the known timer wording. Older and custom summaries are opaque.
export function resultSummary(match: MatchState): string {
  const text = match.summary.trim();
  if (match.winCondition !== 'score') return text;
  const timer = /^The game timer expired at tick (\d+); highest score wins \(top score -?\d+\)\.$/.exec(text);
  if (!timer) return text;
  const ticks = Number(timer[1]);
  return Number.isSafeInteger(ticks) ? `Time expired after ${formatTickLimit(ticks, TPS)}.` : text;
}

/** "Player 2", or "Player 1 (you)" for the slot the player is sitting in. */
export function formatPlayerLabel(owner: number, humanPlayerId: number): string {
  return owner === humanPlayerId ? `Player ${owner} (you)` : `Player ${owner}`;
}

export interface MatchWinner {
  /** The owners that won. Empty when nobody did, or when nobody can be named. */
  readonly owners: readonly number[];
  /** The line the player reads. Never empty for a finished match. */
  readonly line: string;
}

function ownersOf(scores: MatchState['scores']): number[] {
  return scores === null
    ? []
    : Object.keys(scores).map(Number).sort((left, right) => left - right);
}

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

function nameWinners(owners: readonly number[], humanPlayerId: number): MatchWinner {
  if (owners.length === 1 && owners[0] === humanPlayerId) {
    return { owners, line: `Winner: you (Player ${humanPlayerId})` };
  }
  const labels = owners.map((owner) => formatPlayerLabel(owner, humanPlayerId));
  return { owners, line: `${owners.length > 1 ? 'Winners' : 'Winner'}: ${joinLabels(labels)}` };
}

/** The finished world can identify a winning team even when it trails in
 *  points. Older or partial results may only have the human outcome. */
export function resolveMatchWinner(
  matchState: MatchState,
  humanPlayerId: number,
): MatchWinner | null {
  const { outcome, winCondition, scores } = matchState;
  if (!isFinished(outcome)) {
    return null;
  }
  if (outcome === 'draw') {
    return { owners: [], line: 'No winner' };
  }
  if (matchState.winningPlayerIds?.length) {
    return nameWinners(matchState.winningPlayerIds, humanPlayerId);
  }
  if (winCondition === 'conquest' && outcome === 'defeat' && matchState.winningPlayerIds?.length === 0) {
    return { owners: [], line: 'Several sides remain' };
  }
  // With no roster, score identifies a winner only for a score victory.
  if (outcome === 'victory') {
    return nameWinners([humanPlayerId], humanPlayerId);
  }
  const owners = ownersOf(scores);
  if (winCondition === 'score' && scores !== null && owners.length > 0) {
    const top = Math.max(...owners.map((owner) => scores[owner]));
    const winners = owners.filter((owner) => scores[owner] === top && owner !== humanPlayerId);
    if (winners.length > 0) return nameWinners(winners, humanPlayerId);
  }
  const opponents = owners.filter((owner) => owner !== humanPlayerId);
  if (opponents.length === 1) return nameWinners(opponents, humanPlayerId);
  return { owners: [], line: 'Winner: your opponents' };
}
