// Phase 2B output-phase system: flushes the dirty Tier-1 slots from the
// per-tick `BridgeStateAccessor` cache back to `world.state.aoe2.*` via
// codecs. Runs LAST in the output phase (registered after `tier3SyncSystem`
// via `registerOutputTail`) so the recorder's diff-listener snapshot
// (fired AFTER the output phase per `civ-engine/world.ts:1746`) sees the
// flushed values.
//
// Include writes made between ticks, then release the recorder snapshot guard.

import { createWorkComponentChanges } from './workComponentChanges';
import { finishTickOutput } from '../commandTransfer';
import type { GameWorld } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';

export function registerBridgeSnapshotSystem(deps: {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  prepareRender?: () => void;
}): void {
  const { world, accessor } = deps;
  const publishWork = createWorkComponentChanges(world);
  world.registerSystem({
    name: 'aoe2BridgeSnapshot',
    phase: 'output',
    execute: () => {
      publishWork();
      accessor.flushOutput();
      deps.prepareRender?.();
      finishTickOutput(world);
    },
  });
}
