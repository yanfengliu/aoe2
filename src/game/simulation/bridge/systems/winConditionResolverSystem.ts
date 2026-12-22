// The HUD and this system use the same deadline and tie rules. Only the
// resolver looks at completed clocks and can end a match.
import { victorySystem } from '../victorySystem';
import { areAllied } from '../../alliances';
import type { VictoryCountdown } from '../../victoryCountdown';
import type { GameWorld } from '../pureHelpers';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import { playerResourcesCodec, playerTeamsCodec } from '../bridgeStateSerialize';
import { getSurvivingOwners } from '../conquestPresence';
import { INDIVIDUAL_DEFEAT, readVictoryRace } from '../victoryRace';

export interface WinConditionResolverSystemDeps {
  world: GameWorld;
  humanPlayerId: number;
  legacyReplay?: boolean;
  accessor: BridgeStateAccessor;
  isMatchRunning: () => boolean;
  finalizeMatchEnd: (
    outcome: 'victory' | 'defeat' | 'draw',
    winCondition: 'conquest' | 'wonder' | 'relic' | 'score',
    summary: string,
  ) => void;
}

function countdownSummary(winner: VictoryCountdown, deps: WinConditionResolverSystemDeps): string {
  const { kind, owner, relation } = winner;
  if (kind === 'wonder') {
    if (relation === 'self') return 'Wonder Victory! Your Wonder endured the countdown.';
    if (relation === 'ally') return `Wonder Victory! Your ally Player ${owner} defended a Wonder for the full countdown.`;
    return deps.legacyReplay
      ? INDIVIDUAL_DEFEAT.wonder
      : `Wonder Defeat. Player ${owner} defended a Wonder for the full countdown.`;
  }

  const teams = deps.accessor.get(playerTeamsCodec);
  const hasAlly = !deps.legacyReplay && [...deps.accessor.get(playerResourcesCodec).keys()]
    .some((other) => other !== owner && areAllied(teams, owner, other));
  if (relation !== 'enemy') {
    return hasAlly
      ? 'Relic Victory! Your team held every relic for the full countdown.'
      : 'Relic Victory! You held every relic for the full countdown.';
  }
  if (deps.legacyReplay) return INDIVIDUAL_DEFEAT.relic;
  return hasAlly
    ? 'Relic Defeat. The enemy team held every relic for the full countdown.'
    : `Relic Defeat. Player ${owner} held every relic for the full countdown.`;
}

export function registerWinConditionResolverSystem(deps: WinConditionResolverSystemDeps): void {
  deps.world.registerSystem({
    name: victorySystem(deps.legacyReplay),
    phase: 'postUpdate',
    after: ['prototypeRelicCountdown'],
    execute() {
      if (!deps.isMatchRunning()) return;
      const winner = readVictoryRace(deps, 'completed').leadingCountdown;
      if (!winner) return;
      // A teammate can finish the countdown on the same impact that
      // eliminates the human. Only surviving seats share a timed win.
      if (winner.relation === 'ally' && !getSurvivingOwners(deps.world, deps.accessor).includes(deps.humanPlayerId)) {
        const condition = winner.kind === 'wonder' ? 'Wonder' : 'Relic';
        deps.finalizeMatchEnd('defeat', winner.kind,
          `You were eliminated as your ally Player ${winner.owner} completed the ${condition} countdown.`);
        return;
      }
      deps.finalizeMatchEnd(
        winner.relation === 'enemy' ? 'defeat' : 'victory',
        winner.kind,
        countdownSummary(winner, deps),
      );
    },
  });
}
