// Schemas 2 and 3 store the simulation in the engine snapshot. Flush the
// remaining bridge state and system intentions here. Schema 3 human orders
// are already published by each completed gesture and live command drain.
// Saving does not submit either queue or advance the world.

import { assertStableCommands } from '../commandTransfer';
import type { SaveBlob } from '../saveSchema';
import { SAVE_SCHEMA_VERSION } from '../saveSchema';
import type { GameWorld } from './pureHelpers';
import type { BridgeState } from './bridgeState';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { VisibilityCell } from './visibilityCell';
import { flushPendingCommandsState, flushTier3State } from './tier3SyncSystem';
import { TIER_3_SLOTS } from './bridgeStateSerialize';

interface MatchStateLike {
  outcome: 'running' | 'victory' | 'defeat' | 'draw';
  summary: string;
  winCondition: 'conquest' | 'wonder' | 'relic' | 'score' | null;
  scores: Record<number, number> | null;
  wonderCountdownTicks: number | null;
  relicCountdownTicks: number | null;
}

export interface SaveGameDeps {
  world: GameWorld;
  getSeed: () => string;
  matchState: MatchStateLike;
  state: BridgeState;
  accessor: BridgeStateAccessor;
  visibilityCell: VisibilityCell;
  legacyReplay: boolean;
}

export interface SaveGameOps {
  saveGame(): SaveBlob;
}

export function createSaveGameOps(deps: SaveGameDeps): SaveGameOps {
  const { world, getSeed, matchState, state, accessor, visibilityCell } = deps;
  const { pendingCommands } = state;

  function flushBeforeSerialize(): void {
    // civ-engine 1.0 absorb: strict mode is the default and saveGame runs
    // between ticks, so the pre-serialize state writes must go through
    // the engine's sanctioned maintenance window. Same flush semantics
    // as before; the wrapper only marks the phase as writable.
    world.runMaintenance(() => {
      accessor.flush();
      flushTier3State(world, visibilityCell, matchState);
      flushPendingCommandsState(world, pendingCommands);
    });
  }

  function saveGame(): SaveBlob {
    assertStableCommands(world);
    flushBeforeSerialize();
    const worldSnapshot = world.serialize();
    // Attack cues are checkpoint evidence for deterministic replay scrubbing,
    // not user-save state. `serialize()` returns a detached snapshot, so strip
    // only the returned copy and leave the live recorder slot intact.
    const snapshotState = (worldSnapshot as {
      state?: Record<string, unknown>;
    }).state;
    if (!snapshotState) throw new Error('Save snapshot is missing world state.');
    delete snapshotState[TIER_3_SLOTS.replayUnitAttacks];
    // A legacy replay deliberately lacks this slot. Upgrade the detached
    // save only, without changing what the recorder or the viewer sees.
    if (deps.legacyReplay) {
      snapshotState[TIER_3_SLOTS.pendingHumanCommands] = [];
    } else if (!Array.isArray(snapshotState[TIER_3_SLOTS.pendingHumanCommands])) {
      throw new Error('Save snapshot is missing its pending human orders.');
    }
    return {
      schema: SAVE_SCHEMA_VERSION,
      seed: getSeed(),
      worldSnapshot,
    };
  }

  return {
    saveGame,
  };
}
