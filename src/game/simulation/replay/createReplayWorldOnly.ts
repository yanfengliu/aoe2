import type { VisibilityMapState, WorldSnapshot } from 'civ-engine';

import { createWorld } from '../bridge/createWorld';
import { LayeredVisibilityMap } from '../bridge/layeredVisibilityMap';
import type { GameWorld } from '../bridge/pureHelpers';
import { visibilityStateFromSlots } from '../bridge/visibilitySlots';
import type { SaveBlobV2, SaveBlobV3 } from '../saveSchema';
import { TIER_3_SLOTS } from '../bridge/bridgeStateSerialize';
import { attachReplayWorldApi } from './replayWorldContext';

export interface CreateReplayWorldOnlyOptions {
  seed?: string;
  /** Original playtest score deadline, in ticks from the start of the match. */
  gameLength?: number;
  /** Older bundles only wrote the human queue on certain input ticks. */
  legacyHumanQueue?: boolean;
  /** Pre-team recordings can have the same save schema as a team match. */
  legacyMatchRules?: boolean;
}

export function createReplayWorldOnly(
  snapshot: WorldSnapshot,
  options: CreateReplayWorldOnlyOptions = {},
): GameWorld {
  const seed = options.seed ?? String(snapshot.config.seed ?? 'aoe2-replay');
  // Bundles have no outer save version. Legacy recordings must keep their
  // exact set of state keys at bootstrap and throughout playback.
  const hasHumanOrders = 'state' in snapshot && Object.hasOwn(snapshot.state, TIER_3_SLOTS.pendingHumanCommands);
  const savedGame: SaveBlobV2 | SaveBlobV3 = {
    schema: hasHumanOrders ? 3 : 2,
    seed,
    worldSnapshot: snapshot,
  };
  const visibility = LayeredVisibilityMap.fromState(readVisibilityState(snapshot));
  const result = createWorld(seed, visibility, savedGame, 'replay', {
    gameLength: options.gameLength, legacyHumanQueue: options.legacyHumanQueue,
    legacyMatchRules: options.legacyMatchRules,
  });
  attachReplayWorldApi(result.world, result);
  return result.world;
}

function readVisibilityState(snapshot: WorldSnapshot): VisibilityMapState {
  const state = (snapshot as { state?: Record<string, unknown> }).state ?? {};
  return visibilityStateFromSlots(state, (slot) => new Error(`Replay snapshot is missing ${slot}.`));
}
