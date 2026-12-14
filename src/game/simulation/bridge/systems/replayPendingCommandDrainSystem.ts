// Replay mode only: empties the bridge's pending-command queue each tick,
// before the AI system runs. Moved verbatim from `registerAllSystems.ts` for
// its 500-line budget when the attack warning's hit recorder was wired there
// (v0.3.235).

import { TIER_3_SLOTS } from '../bridgeStateSerialize';
import type { RegisterAllSystemsDeps } from '../registerAllSystemsTypes';

export const REPLAY_DRAIN_SYSTEM_NAME = 'aoe2ReplayPendingCommandDrain';

export function registerReplayPendingCommandDrainSystem(
  world: RegisterAllSystemsDeps['world'],
  pendingCommands: RegisterAllSystemsDeps['pendingCommands'],
): void {
  world.registerSystem({
    name: REPLAY_DRAIN_SYSTEM_NAME,
    phase: 'update',
    before: ['prototypeAi'],
    execute() {
      pendingCommands.length = 0;
      // The recorded stream alone submits commands. Preserve an exact
      // checkpoint until its first tick, then retire its human shadow.
      const slot = TIER_3_SLOTS.pendingHumanCommands;
      const shadow = world.getState(slot);
      if (Array.isArray(shadow) && shadow.length > 0) world.setState(slot, []);
    },
  });
}
