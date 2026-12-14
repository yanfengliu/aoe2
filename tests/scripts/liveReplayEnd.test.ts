import { MemorySink, type SessionBundle } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';

import { createRecordingService } from '../../src/game/recording/RecordingService';
import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { inspect } from './replayInspectHelper';

describe('check a recording exported during play', () => {
  it.each(['writeSnapshot', 'writeTick'] as const)('reports an interrupted %s before stop', async method => {
    const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
    const recording = createRecordingService({ world: bridge.world, inMemoryOnly: true, snapshotInterval: 2 });
    await recording.start();
    try {
      bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
      expect(bridge.setSelectionStance('no-attack')).toBe(true);
      const durable = method === 'writeSnapshot' ? 0 : 2;
      bridge.step(method === 'writeSnapshot' ? 100 : 200);
      const write = vi.spyOn(MemorySink.prototype, method).mockImplementationOnce(() => {
        throw new Error('test write interrupted');
      });
      try {
        bridge.step(100);
        expect(write).toHaveBeenCalledTimes(1);
      } finally {
        write.mockRestore();
      }
      const file = JSON.parse(await (await recording.exportBundle()).text()) as ReplayBundle;
      const checked = inspect(file, '--verify');
      expect(checked.text).not.toContain('selfCheck PASS');
      expect(checked.status).toBe(1);
      expect(checked.text).toContain('incomplete');
      const host = recording.bundle({ includeEndSnapshot: true })!;
      for (const exportView of [file, host, recording.bundle()!]) {
        expect(exportView.metadata).toMatchObject({ incomplete: true, persistedEndTick: durable });
        expect(exportView.snapshots.map(s => s.tick)).toEqual(durable ? [durable] : []);
      }
      Reflect.deleteProperty(host.metadata, 'incomplete');
      expect(recording.bundle()!.metadata.incomplete).toBe(true);
    } finally {
      await recording.stop();
    }
  });

  it.each([null, 2] as const)('verifies the last step between checkpoints (interval %s)', async snapshotInterval => {
    const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
    bridge.step(200);
    const { world } = bridge;
    const recording = createRecordingService({ world, inMemoryOnly: true, snapshotInterval });
    await recording.start();
    try {
      bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
      expect(bridge.setSelectionStance('no-attack')).toBe(true);
      bridge.step(300);
      const original = recording.bundle()!;
      expect(original.snapshots.map(s => s.tick)).toEqual(snapshotInterval ? [4] : []);
      const state = world.serialize();
      const exportInProgress = recording.exportBundle();
      // Advancing the game must never move a checkpoint in an earlier export.
      expect(world.tick).toBe(5);
      expect(recording.bundle()!.snapshots).toEqual(original.snapshots);
      bridge.step(100);
      const file = JSON.parse(await (await exportInProgress).text()) as ReplayBundle;
      const checked = inspect(file, '--ticks', '5', '--verify');
      expect(checked.status, checked.text).toBe(0);
      expect(checked.text).toContain('horizon=(2,5] transitions=3/3');
      expect(file.metadata).toMatchObject({ startTick: 2, endTick: 5, persistedEndTick: 5 });
      expect(file.snapshots.map(entry => entry.tick)).toEqual(snapshotInterval ? [4, 5] : [5]);
      expect(file.snapshots.at(-1)?.snapshot).toEqual(state);
      const continued = JSON.parse(await (await recording.exportBundle()).text()) as SessionBundle;
      expect(continued.snapshots.map(s => s.tick)).toEqual(snapshotInterval ? [4, 6] : [6]);
      expect(recording.bundle()!.snapshots.map(s => s.tick)).toEqual(snapshotInterval ? [4, 6] : []);
    } finally {
      await recording.stop();
    }
  });
});
