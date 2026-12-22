import { deepEqualWithPath } from 'civ-engine';

import { TIER_3_SLOTS } from '../simulation/bridge/bridgeStateSerialize';
import { assertReplayAdmission } from '../simulation/bridge/humanCommandBoundary';
import { validateHumanCommands, type HumanCommand } from '../simulation/bridge/humanCommandCodec';
import type { GameWorld } from '../simulation/bridge/pureHelpers';
import { REPLAY_DRAIN_SYSTEM_NAME } from '../simulation/bridge/systems/replayPendingCommandDrainSystem';
import { createReplayWorldOnly } from '../simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../simulation/replay/replayWorldContext';
import { recordedIndividualVictory } from './replayScoreTimer';
import type { ReplayBundle } from './ReplayController';
import { indexCommands, replayUpperBoundFor } from './replayControllerHelpers';

// forkAt records a synthetic session in a replay world, with the source
// snapshot taken before any substitutions. The policy harness instead uses
// a live world. Labels are user-editable and cannot distinguish the two.
function isReplayFork({ metadata }: ReplayBundle): boolean {
  return metadata.sourceKind === 'synthetic' && metadata.policySeed === undefined
    && metadata.registration?.systems.some(({ name }) => name === REPLAY_DRAIN_SYSTEM_NAME) === true;
}

// A recorder can checkpoint after input and before the next tick. Those
// gestures are external input, invisible to a command-only resimulation at
// the checkpoint itself. Replay their admission at that boundary. Do not
// copy AI, economics, components or any other simulation output from it.
export function createReplayAdvance(
  bundle: ReplayBundle, commandsByTick?: ReturnType<typeof indexCommands>,
): (world: GameWorld) => void {
  const parked = new Map<number, HumanCommand[]>();
  const end = replayUpperBoundFor(bundle);
  const slot = TIER_3_SLOTS.pendingHumanCommands;
  const start = bundle.metadata.startTick;
  const initial = { tick: start, snapshot: bundle.initialSnapshot };
  for (const { tick, snapshot } of [initial, ...bundle.snapshots]) {
    // openAt restores the first frame. Still verify its parked inputs.
    if (tick < start || tick > end || !('state' in snapshot)) continue;
    if (!Object.hasOwn(snapshot.state, slot)) continue;
    const input = snapshot.state[slot];
    validateHumanCommands(input);
    if (!input.length) continue;
    // A later click can extend the recorded prefix. Terminal input has no
    // submission, and a fork may replace or drop its first submissions.
    let orders = input;
    if (tick < end && !(tick === start && isReplayFork(bundle))) {
      commandsByTick ??= indexCommands(bundle.commands);
      const recorded = (commandsByTick.get(tick) ?? []).slice(0, input.length)
        .map(({ type, data }) => ({ type, data }));
      if (!deepEqualWithPath(input, recorded).equal) {
        throw new Error(`Replay submission disagrees with pending orders at tick ${tick}.`);
      }
      validateHumanCommands(recorded);
      orders = recorded;
    }
    // Hydration checks ownership even on an input-only recording, where
    // selfCheck has no segments. Stale initial orders retain their one
    // engine submission attempt. Later checkpoints must pass admission.
    const checkpoint = createReplayWorldOnly(snapshot, { legacyMatchRules: recordedIndividualVictory(bundle) });
    if (tick === start) continue;
    if (!getReplayWorldContext(checkpoint)?.api?.isMatchRunning()) {
      throw new Error(`Replay admission failed at tick ${tick} outside a running match.`);
    }
    assertReplayAdmission(checkpoint, orders);
    parked.set(tick, structuredClone(orders));
  }

  return (world) => {
    world.step();
    const commands = parked.get(world.tick);
    if (!commands) return;
    const api = getReplayWorldContext(world)?.api;
    if (!api) throw new Error('Checkpoint input requires the game replay world.');
    if (api.isMatchRunning()) api.humanCommands.replayInputs(commands);
  };
}
