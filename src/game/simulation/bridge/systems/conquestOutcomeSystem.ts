// Conquest end-of-match check. Runs every postUpdate after the
// Wonder/Relic resolver. Victory requires the human to survive and every
// enemy to be out. Defeat is personal even when an ally fights on.

import type { GameWorld } from '../pureHelpers';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import { playerResourcesCodec, playerTeamsCodec } from '../bridgeStateSerialize';
import { isEnemyOwner } from '../../alliances';
import { victorySystem } from '../victorySystem';
import { conquestPresence } from '../conquestPresence';

export interface ConquestOutcomeSystemDeps {
  legacyReplay?: boolean;
  world: GameWorld;
  humanPlayerId: number;
  // Phase 2D: playerResources migrated to world.state.aoe2.* via accessor.
  // The keys() set is used as the canonical owner-list (every owner with a
  // resource bank, including AI players seeded by scenarioSeedOps).
  accessor: BridgeStateAccessor;
  isMatchRunning: () => boolean;
  finalizeMatchEnd: (
    outcome: 'victory' | 'defeat' | 'draw',
    winCondition: 'conquest' | 'wonder' | 'relic' | 'score',
    summary: string,
  ) => void;
}

export function registerConquestOutcomeSystem(deps: ConquestOutcomeSystemDeps): void {
  const {
    world,
    humanPlayerId,
    accessor,
    isMatchRunning,
    finalizeMatchEnd,
  } = deps;

  world.registerSystem({
    name: 'prototypeConquestOutcome',
    phase: 'postUpdate',
    after: [victorySystem(deps.legacyReplay)],
    execute(activeWorld) {
      if (!isMatchRunning()) {
        return;
      }

      const players = accessor.get(playerResourcesCodec);
      const { eliminated, humanHasExempt, anyoneHasExempt, humanHoldsUnstartedFoundation, anyoneHoldsUnstartedFoundation } =
        conquestPresence(activeWorld, accessor, deps.legacyReplay, humanPlayerId);
      const humanAlive = !eliminated.has(humanPlayerId);
      // An ALLY still standing is not an enemy still standing: with teams, the
      // match is decided when every other SIDE is gone, which is what makes an
      // ally worth having rather than one more player to outlive.
      const teams = accessor.get(playerTeamsCodec);
      let allEnemiesEliminated = true;
      for (const owner of players.keys()) {
        if (!isEnemyOwner(teams, humanPlayerId, owner)) continue;
        if (!eliminated.has(owner)) {
          allEnemiesEliminated = false;
          break;
        }
      }

      // A surviving ally precludes mutual annihilation. Old recordings
      // compared the human alone against the enemy side.
      if (eliminated.size === players.size || (deps.legacyReplay && !humanAlive && allEnemiesEliminated)) {
        finalizeMatchEnd(
          'draw',
          'conquest',
          anyoneHasExempt
            ? 'No player has units or buildings left that count toward conquest.'
            : anyoneHoldsUnstartedFoundation
              ? 'Mutual annihilation: no player has units or started buildings left.'
              : "Mutual annihilation: every player's units and buildings were destroyed on the same tick.",
        );
        return;
      }
      if (!humanAlive) {
        finalizeMatchEnd(
          'defeat',
          'conquest',
          humanHasExempt
            ? 'You have no units or buildings left that count toward conquest.'
            : humanHoldsUnstartedFoundation
              ? 'You have no units or started buildings left.'
              : 'All of your units and buildings have been destroyed.',
        );
        return;
      }
      if (allEnemiesEliminated) {
        finalizeMatchEnd('victory', 'conquest', 'All enemy forces have been eliminated.');
      }
    },
  });
}
