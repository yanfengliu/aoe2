import 'fake-indexeddb/auto';
import { SessionReplayer, type SessionBundle } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createRecordingService } from '../../src/game/recording/RecordingService';
import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { loadCurrentSessionAsReplay } from '../../src/game/replay/loadCurrentSession';
import { loadPriorSessionAsReplay } from '../../src/game/replay/loadPriorSession';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { findOwnedUnit } from './replayCommandHelpers';

const slot = 'aoe2.pendingHumanCommands';

async function start(persist = false, snapshotInterval: number | null = 1) {
  const bridge = createSimulationBridge('unit-repair-fixture');
  bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
  const recording = createRecordingService({
    world: bridge.world, snapshotInterval, inMemoryOnly: !persist,
    databaseName: 'aoe2-parked-recording-exports',
  });
  await recording.start();
  return { bridge, recording };
}

function open(bundle: SessionBundle, tick: number) {
  const typed = bundle as unknown as ReplayBundle;
  const replayer = SessionReplayer.fromBundle(typed, {
    worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
    advance: createReplayAdvance(typed),
  });
  expect(bundle.snapshots.map((frame) => frame.tick)).toEqual(tick ? [tick] : []);
  const state = replayer.openAt(tick).getState(slot);
  expect(state).toMatchObject([{ type: 'unit.move', data: { target: { x: 12, y: 18 } } }]);
  if (tick) expect(replayer.selfCheck()).toMatchObject({ ok: true, checkedSegments: 1 });
}

describe('active recordings between input and the next tick', () => {
  it.each([
    ['bundle', 0], ['bundle', 1], ['file', 0], ['file', 1],
  ] as const)('includes current parked input in the %s at tick %i', async (kind, tick) => {
    const { bridge, recording } = await start();
    try {
      if (tick) {
        expect(bridge.setSelectionStance('no-attack')).toBe(true);
        bridge.step(100);
      }
      bridge.setPaused(true);
      expect(bridge.issueMoveCommand(12, 18)).toBe(true);
      const read = async (): Promise<SessionBundle> => kind === 'bundle'
        ? recording.bundle()!
        : JSON.parse(await (await recording.exportBundle()).text()) as SessionBundle;
      const bundle = await read();
      expect(bundle.commands).toHaveLength(tick);
      open(bundle, tick);
      const snapshot = tick ? bundle.snapshots[0]!.snapshot : bundle.initialSnapshot;
      const state = worldStateOf({ worldSnapshot: snapshot });
      (state[slot] as unknown[]).pop();
      expect(bridge.world.getState(slot)).toHaveLength(1);
      open(await read(), tick);

      // A read must not alter the recorder's earlier checkpoints.
      bridge.setPaused(false);
      bridge.step(100);
      const later = recording.bundle()!;
      const original = tick ? later.snapshots[0]!.snapshot : later.initialSnapshot;
      expect(worldStateOf({ worldSnapshot: original })[slot]).toEqual([]);
      expect(later.commands).toHaveLength(tick + 1);
    } finally {
      await recording.stop();
    }
  });

  it('adds a detached export checkpoint between periodic snapshots without advancing time', async () => {
    const { bridge, recording } = await start(false, null);
    try {
      expect(bridge.setSelectionStance('no-attack')).toBe(true);
      bridge.step(100);
      expect(recording.bundle()!.snapshots).toEqual([]);
      bridge.setPaused(true);
      expect(bridge.issueMoveCommand(12, 18)).toBe(true);
      const first = recording.bundle()!;
      expect(first.metadata).toMatchObject({ endTick: 1, persistedEndTick: 1 });
      open(first, 1);
      expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
      const second = recording.bundle()!;
      expect(second.snapshots).toHaveLength(1);
      const ordersAtExport = (bundle: SessionBundle) =>
        worldStateOf({ worldSnapshot: bundle.snapshots[0]!.snapshot })[slot];
      expect(ordersAtExport(first)).toHaveLength(1);
      expect(ordersAtExport(second)).toHaveLength(2);
      expect(bridge.world.tick).toBe(1);
      bridge.setPaused(false);
      bridge.step(100);
      expect(recording.bundle()!.snapshots).toEqual([]);
    } finally {
      await recording.stop();
    }
  });

  it.each(['live', 'prior'])('opens %s input-only recordings without enabling forward playback', async (source) => {
    const { bridge, recording } = await start(source === 'prior');
    let current = bridge;
    const replayController = createReplayController({
      isLivePaused: () => true,
      bridgeCell: { current: () => current, replace: (next) => { current = next; } },
    });
    try {
      bridge.setPaused(true);
      expect(bridge.issueMoveCommand(12, 18)).toBe(true);
      const sessionId = recording.bundle()!.metadata.sessionId;
      if (source === 'prior') await recording.stop();
      const result = source === 'prior'
        ? await loadPriorSessionAsReplay({ replayController, recording }, sessionId)
        : loadCurrentSessionAsReplay({ replayController, recording });
      expect(result).toEqual({ status: 'ok' });
      expect(replayController.bundle?.snapshots).toHaveLength(0);
      expect(current.world.getState(slot)).toHaveLength(1);
      replayController.play();
      replayController.stepForward();
      expect(replayController.isPlaying()).toBe(false);
      expect(replayController.currentTick).toBe(0);
      expect(current.world.getState(slot)).toHaveLength(1);
      replayController.exitReplay();
      expect(current).toBe(bridge);
      expect(bridge.world.getState(slot)).toHaveLength(1);
    } finally {
      await recording.stop();
    }
  });
});
