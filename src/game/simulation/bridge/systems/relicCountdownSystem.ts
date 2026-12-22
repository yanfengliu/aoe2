// A side holding every relic in its Monasteries has exactly one clock.
// matchEndOps chooses a contributing player to represent it in the save.

import { countdownTotalTicks } from '../countdownLengths';
import type { GameWorld } from '../pureHelpers';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import { matchSettingsCodec, relicCountdownsCodec } from '../bridgeStateSerialize';

export interface RelicCountdownSystemDeps {
  world: GameWorld;
  // Phase 2D: relicCountdowns + relicCountdownOverrides both flow through accessor.
  accessor: BridgeStateAccessor;
  currentRelicHoldingOwner: () => number | null;
  isMatchRunning: () => boolean;
}

export function registerRelicCountdownSystem(deps: RelicCountdownSystemDeps): void {
  const {
    world,
    accessor,
    currentRelicHoldingOwner,
    isMatchRunning,
  } = deps;

  world.registerSystem({
    name: 'prototypeRelicCountdown',
    phase: 'postUpdate',
    after: ['prototypeWonderCountdown'],
    execute() {
      if (!isMatchRunning()) {
        return;
      }
      // §4.3 conquest-only: the relic clock never opens.
      if (accessor.get(matchSettingsCodec).conquestOnly) {
        return;
      }
      const holdingOwner = currentRelicHoldingOwner();
      const relicCountdowns = accessor.get(relicCountdownsCodec);
      let dirty = false;
      if (holdingOwner === null) {
        if (relicCountdowns.size > 0) {
          relicCountdowns.clear();
          accessor.markDirty(relicCountdownsCodec);
        }
        return;
      }
      let entry = relicCountdowns.get(holdingOwner);
      if (!entry) {
        const totalTicks = countdownTotalTicks(accessor, holdingOwner, 'relic');
        entry = { remainingTicks: totalTicks, totalTicks, lastCompletedTick: null };
        relicCountdowns.set(holdingOwner, entry);
        dirty = true;
      }
      // Drop the old side's clock if ownership changed without a loose relic.
      for (const existingOwner of [...relicCountdowns.keys()]) {
        if (existingOwner !== holdingOwner) {
          relicCountdowns.delete(existingOwner);
          dirty = true;
        }
      }
      // FU7: once completed, the countdown freezes at 0 — the resolver picks
      // the winner downstream.
      if (entry.lastCompletedTick !== null) {
        if (dirty) accessor.markDirty(relicCountdownsCodec);
        return;
      }
      entry.remainingTicks -= 1;
      if (entry.remainingTicks <= 0) {
        entry.lastCompletedTick = world.tick;
      }
      accessor.markDirty(relicCountdownsCodec);
    },
  });
}
