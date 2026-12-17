import { SessionRecorder, SessionReplayer } from 'civ-engine';
import { expect, it, vi } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { inspect } from './replayInspectHelper';

function movingVillager() {
  const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
  const unitId = findOwnedUnit(bridge, 1, 'villager').id;
  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
  recorder.connect();
  for (const id of [99999, unitId]) {
    const result = bridge.world.submitWithResult('unit.move', { unitId: id, target: { x: 12, y: 18 } });
    expect(result.accepted).toBe(id === unitId);
  }
  for (let n = 0; n < 20; n++) bridge.step(100);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  expect(bundle.snapshots.map(row => row.tick)).toEqual([20]);
  return { bundle, unitId };
}

it('lets each checked tick go after a file trace without exposing the shared recording', () => {
  const { bundle } = movingVillager();
  const observed = vi.spyOn(SessionReplayer, 'fromBundle');
  try {
    const exact = inspect(bundle, '--trace');
    expect(exact.status, exact.text).toBe(0);
    expect(observed).toHaveBeenCalledOnce();
    const source = observed.mock.calls[0]![0];
    expect(source.ticks.length).toBe(20);
    for (const entry of source.ticks) {
      const first = entry.diff;
      const saved = JSON.stringify(first);
      expect(first.tick).toBe(entry.tick);
      first.state.set['inspection.probe'] = [entry.tick];
      expect(JSON.stringify(entry.diff)).toBe(saved);
      expect(entry.diff.components).not.toBe(first.components);
    }
  } finally {
    observed.mockRestore();
  }
});

it('compares submissions but only traces emitted diffs when requested', () => {
  const { bundle } = movingVillager();
  const ordinary = inspect(bundle, '--verify');
  expect(ordinary.status, ordinary.text).toBe(0);
  expect(ordinary.text).toContain('submissions=0 tickDiffs=off');
  expect(ordinary.text).toContain('Submissions checked=2 accepted=1 rejected=1');
  const exact = inspect(bundle, '--trace', '--verify', '--ticks', '0,20');
  expect(exact.status, exact.text).toBe(0);
  expect(exact.text).toContain('selfCheck PASS');
  expect(exact.text).toContain('submissions=0 tickDiffs=0');
  expect(exact.text).toContain('transitions=20/20');
  expect(exact.text).toContain('Replay inspection:');
});

it('locates a transient position change by exact tick, path and entity even with matching endpoints', () => {
  const { bundle, unitId } = movingVillager();
  const step = bundle.ticks.find(row => row.diff.components.position?.set.some(([id]) => id === unitId))!;
  const point = step.diff.components.position!.set.find(([id]) => id === unitId)![1] as { x: number };
  point.x++;
  expect(step.tick).toBeLessThan(20);
  expect(inspect(bundle, '--verify').status).toBe(0);
  const result = inspect(bundle, '--trace');
  expect(result.status, result.text).toBe(1);
  expect(result.text).toContain('selfCheck DIVERGED');
  expect(result.text).toContain('Coverage complete=yes');
  expect(result.text).toContain('state=0 events=0 executions=0 submissions=0 tickDiffs=1');
  expect(result.text).toContain(`First issue at tick ${step.tick} | tick diff components.position.set[`);
  expect(result.text).toContain(`.x (recorded entity #${unitId}, replayed entity #${unitId})`);
});

it('reports a redundant write, bounds the sample list and distinguishes a missing side', () => {
  const { bundle } = movingVillager();
  for (const { diff } of bundle.ticks) diff.state.set['extra.copy'] = [];
  const result = inspect(bundle, '--trace');
  expect(result.status, result.text).toBe(1);
  expect(result.text).toContain('tickDiffs=20');
  expect(result.text).toContain('First issue at tick 1 | tick diff state.set.extra.copy (recorded only)');
  expect(result.text).toContain('15 more differing ticks');
  expect(result.text.length).toBeLessThan(1800);
});

it('pinpoints a changed rejection explanation without printing the command or its message', () => {
  const { bundle } = movingVillager();
  const command = bundle.commands[0]!;
  command.result.message = 'private detail from the old run';
  const result = inspect(bundle, '--verify');
  expect(result.status, result.text).toBe(1);
  expect(result.text).toContain('submissions=1');
  expect(result.text).toContain(`First issue at tick 0 | submission ${command.sequence} result differs`);
  expect(result.text).toMatch(/unit_not_found.*message/);
  expect(result.text).not.toContain('private detail');
});

it('does not count submissions beyond the last verified checkpoint', () => {
  const { bundle } = movingVillager();
  bundle.snapshots = [];
  const result = inspect(bundle, '--trace');
  expect(result.status, result.text).toBe(1);
  expect(result.text).toContain('Coverage complete=no');
  expect(result.text).toContain('Submissions checked=0 accepted=0 rejected=0');
  expect(result.text).not.toContain('selfCheck PASS');
});
