// A 0.3.283 HUD export of this order turns east at tick 10. A new game
// continues south. Through that tick the only simulation differences are
// the two direction fields and the new human-input slot, so we can rebuild
// the old checkpoint without committing a megabyte-long recording.
// Bound: one equal-length turn. A historical route that already disagreed
// across a checkpoint must still fail the engine's strict segment check.

import { SessionRecorder, SessionReplayer } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { worldStateOf } from '../simulation/saveBlobTestUtils';

const seed = 'walled-pocket-fixture';
const slot = TIER_3_SLOTS.pendingHumanCommands;
const east = { trafficDirectionX: 1, trafficDirectionY: 0 };
const south = { trafficDirectionX: 0, trafficDirectionY: 1 };

function recordWalk(snapshotInterval: number | null) {
  const bridge = createSimulationBridge(seed);
  const unit = bridge.getEconomyState().units.find((u) => u.x === 2 && u.y === 2);
  if (!unit) throw new Error('missing scout');
  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval });
  recorder.connect();
  expect(bridge.selectEntityById(unit.id)).toBe(true);
  expect(bridge.issueMoveCommand(3, 4)).toBe(true);
  for (let i = 0; i < 10; i += 1) expect(bridge.step(100).ticks).toBe(1);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  expect(bundle.snapshots.at(-1)?.tick).toBe(10);
  expect(bridge.world.getComponent(unit.id, 'unitTransform')).toMatchObject(south);
  return { bundle, id: unit.id };
}

function historicalWalk(interval: number | null) {
  const { bundle, id } = recordWalk(interval);
  for (const worldSnapshot of [bundle.initialSnapshot, ...bundle.snapshots.map((s) => s.snapshot)]) {
    const state = worldStateOf({ worldSnapshot });
    expect(state[slot]).toEqual([]);
    delete state[slot];
  }
  for (const { diff } of bundle.ticks) delete diff.state.set[slot];
  const terminal = bundle.snapshots.at(-1)!.snapshot;
  const delta = bundle.ticks.at(-1)!.diff;
  for (const rows of [terminal.components.unitTransform, delta.components.unitTransform.set]) {
    const transform = new Map(rows).get(id);
    if (!transform) throw new Error('missing recorded move');
    Object.assign(transform, east);
  }
  return { bundle, id };
}

function replay(bundle: ReplayBundle) {
  return SessionReplayer.fromBundle(bundle, {
    worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
    advance: createReplayAdvance(bundle),
  });
}

describe('historical walk orders', () => {
  it.each([null, 8])('plays the recorded turn with checkpoint interval %s and agrees with seek', (interval) => {
    const { bundle, id } = historicalWalk(interval);
    const player = replay(bundle);
    expect(player.selfCheck()).toMatchObject({
      ok: true, checkedSegments: bundle.snapshots.length, skippedSegments: [], coverage: { complete: true },
    });
    const playing = player.openAt(9);
    playing.step();
    expect(playing.getComponent(id, 'unitTransform')).toMatchObject(east);
    expect(playing.serialize()).toEqual(player.openAt(10).serialize());
  });

  it('keeps the new turn for a current replay and for a live load of the old checkpoint', () => {
    const current = recordWalk(8);
    expect(replay(current.bundle).selfCheck()).toMatchObject({ ok: true, checkedSegments: 2 });
    const { bundle, id } = historicalWalk(8);
    const worldSnapshot = bundle.snapshots[0]!.snapshot;
    const live = createSimulationBridge(seed, { savedGame: { schema: 2, seed, worldSnapshot } });
    expect(live.world.tick).toBe(8);
    expect(live.step(200).ticks).toBe(2);
    expect(live.world.getComponent(id, 'unitTransform')).toMatchObject(south);
    expect(live.saveGame().schema).toBe(3);
  });

  it('reports a real divergence when the legacy checkpoint already lost its route at tick 9', () => {
    const { bundle } = historicalWalk(9);
    const check = replay(bundle).selfCheck();
    expect(check).toMatchObject({ ok: false, checkedSegments: 2, skippedSegments: [] });
    expect(check.stateDivergences).toMatchObject([{
      fromTick: 9, toTick: 10, firstDifferingPath: expect.stringContaining('trafficDirection'),
    }]);
  });
});
