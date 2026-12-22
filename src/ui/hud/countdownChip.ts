// The top bar's Wonder/Relic countdown chip, as a pure view (work 132).
//
// The chip states the time the running victory countdown has left the way DE's
// timer panel does, minutes and seconds of game time, and the years the same
// ticks are, so the two figures a player reads can never disagree: the years
// are the seconds shown, over the five seconds of a year, rounded up
// (`countdownYearsLeft`). The controller draws this view; it adds no rule.

import { HUMAN_PLAYER_ID } from '../../game/simulation/prototypeScenario';
import { countdownYearsLeft, type VictoryCountdown } from '../../game/simulation/victoryCountdown';
import { formatCountdownTicks } from './displayNames';

export interface CountdownChipInput {
  wonderCountdownTicks: number | null;
  relicCountdownTicks: number | null;
  leadingCountdown?: VictoryCountdown | null;
}

export type CountdownChipView =
  | { active: false }
  | {
    active: true;
    kind: VictoryCountdown['kind'];
    owner: number;
    relation: VictoryCountdown['relation'];
    /** The chip's label. */
    label: string;
    /** The time left, MM:SS of game time. */
    value: string;
    /** The years those ticks make. */
    yearsLeft: number;
    /** The chip's tooltip: the rule, with the years and the time in it. */
    tooltip: string;
  };

// Older callers only have the two personal clocks. An explicit null from
// the bridge is authoritative, including in Conquest Only and at match end.
function personalClock(match: CountdownChipInput): VictoryCountdown | null {
  const { wonderCountdownTicks: wonder, relicCountdownTicks: relic } = match;
  if (wonder !== null && (relic === null || wonder <= relic)) {
    return { kind: 'wonder', owner: HUMAN_PLAYER_ID, relation: 'self', remainingTicks: wonder };
  }
  return relic === null ? null : { kind: 'relic', owner: HUMAN_PLAYER_ID, relation: 'self', remainingTicks: relic };
}

function advice({ kind, relation, owner }: VictoryCountdown): string {
  if (relation === 'enemy') {
    return kind === 'wonder'
      ? `Destroy enemy Player ${owner}'s Wonder to stop the countdown.`
      : `Enemy Player ${owner}'s side holds every relic. Destroy a Monastery holding a relic to reset the clock.`;
  }
  if (kind === 'wonder') {
    return relation === 'ally'
      ? `Defend your ally Player ${owner}'s Wonder to win together.`
      : 'Defend your Wonder until the countdown ends.';
  }
  return relation === 'ally'
    ? `Your ally Player ${owner} holds relics. Protect every Monastery holding a relic to win together.`
    : 'Keep every relic safe in your side’s Monasteries until the countdown ends.';
}

export function countdownChipView(match: CountdownChipInput, ticksPerSecond: number): CountdownChipView {
  const clock = match.leadingCountdown === undefined ? personalClock(match) : match.leadingCountdown;
  if (!clock) return { active: false };
  const { kind, owner, relation, remainingTicks: ticks } = clock;
  const name = kind === 'wonder' ? 'Wonder' : 'Relic';
  const value = formatCountdownTicks(ticks, ticksPerSecond);
  const yearsLeft = countdownYearsLeft(ticks);
  const years = yearsLeft === 1 ? '1 year' : `${String(yearsLeft)} years`;
  return {
    active: true,
    kind,
    owner,
    relation,
    label: relation === 'self' ? name : `P${owner} ${name}`,
    value,
    yearsLeft,
    tooltip: `${name} victory in ${years} (${value} of game time). ${advice(clock)}`,
  };
}
