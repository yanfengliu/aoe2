import { SessionRecorder } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { inspect } from './replayInspectHelper';

type Run = 'ordinary' | 'terminal' | 'parked' | 'no-step' | 'no-payloads' | 'failure' | 'tail' | 'waypoints';

function record(mode: Run, startTick = 0): ReplayBundle {
  const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
  bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
  if (startTick) {
    expect(bridge.setSelectionStance('aggressive')).toBe(true);
    bridge.step(100 * startTick);
  }
  if (mode === 'failure') {
    bridge.world.registerSystem({
      name: 'failOnSecondTick', phase: 'update',
      execute(world) { if (world.tick === 1) throw new Error('intentional replay inspection fixture'); },
    });
  }
  const recorder = new SessionRecorder({
    world: bridge.world, snapshotInterval: null, terminalSnapshot: mode !== 'tail',
  });
  recorder.connect();
  if (mode !== 'no-step') {
    if (mode === 'waypoints') {
      expect(bridge.issueMoveCommand(12, 18)).toBe(true);
      expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    } else if (mode !== 'no-payloads') {
      expect(bridge.setSelectionStance('no-attack')).toBe(true);
    }
    bridge.step(100);
  }
  if (mode === 'parked' || mode === 'terminal' || mode === 'no-step') {
    bridge.setPaused(true);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
  }
  if (mode === 'parked' || mode === 'tail' || mode === 'failure') recorder.takeSnapshot();
  if (mode !== 'terminal' && mode !== 'no-step') {
    bridge.setPaused(false);
    bridge.step(100);
  }
  recorder.disconnect();
  return recorder.toBundle() as unknown as ReplayBundle;
}

describe('replay inspection', () => {
  it('keeps unflagged sampling and detail output for a legacy export with missing end metadata', () => {
    const recording = record('ordinary');
    for (const worldSnapshot of [recording.initialSnapshot, ...recording.snapshots.map((s) => s.snapshot)]) {
      delete worldStateOf({ worldSnapshot })['aoe2.pendingHumanCommands'];
    }
    recording.metadata.endTick = 0;
    recording.metadata.persistedEndTick = 0;
    const { status, text, path } = inspect(recording, '--ticks', '0,1,2', '--detail', '1', '1');
    expect(status).toBe(0);
    expect(text).toContain('[replay-inspect] repaired bundle endTick 0 -> 2');
    expect(text).toContain('Replay inspection: ' + path);
    expect(text).toContain('tick  | own | age     | vills (wood)');
    expect(text).toMatch(/^\s*2 \|\s*1 \|/m);
    expect(text).toContain('=== DETAIL: owner 1 at tick 1 (1 villagers) ===');
    expect(text).not.toMatch(/selfCheck|openAt failed/);
    const verified = inspect(recording, '--verify');
    expect(verified.status).toBe(0);
    expect(verified.text).toContain('selfCheck PASS');
  });

  it.each(['terminal', 'parked'] as const)('checks a real %s order through the game advance callback', (mode) => {
    const result = inspect(record(mode), '--ticks', '0,1', '--detail', '1', '--verify');
    const count = mode === 'terminal' ? 1 : 2;
    expect(result.status, result.text).toBe(0);
    expect(result.text).toContain('selfCheck PASS');
    expect(result.text).toContain(`Segments checked=${count} skipped=0`);
    expect(result.text).toContain('Divergences state=0 events=0 executions=0');
    expect(result.text).toContain(`Coverage complete=yes horizon=(0,${count}] transitions=${count}/${count} checkpoints=${count}`);
    expect(result.text).toContain('=== DETAIL: owner 2 at tick 1');
    expect(result.text).not.toContain('openAt failed');
  });

  it('checks the actual horizon when recording starts from a paused move later in a match', () => {
    const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
    bridge.step(300);
    bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
    bridge.setPaused(true);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
    recorder.connect();
    bridge.setPaused(false);
    bridge.step(200);
    recorder.disconnect();
    const result = inspect(recorder.toBundle() as unknown as ReplayBundle, '--verify');
    expect(result.status, result.text).toBe(0);
    expect(result.text).toContain('selfCheck PASS');
    expect(result.text).toContain('Coverage complete=yes horizon=(3,5] transitions=2/2 checkpoints=1');
    expect(result.text).not.toMatch(/openAt failed|Replay inspection/);
  });

  it('uses the game loader even without --verify when an intermediate order contradicts the stream', () => {
    const recording = record('parked');
    const state = worldStateOf({ worldSnapshot: recording.snapshots[0]!.snapshot });
    const orders = state['aoe2.pendingHumanCommands'] as Array<{ data: { target: { x: number } } }>;
    orders[0]!.data.target.x++;
    for (const flags of [['--ticks', '1'], ['--verify']]) {
      const result = inspect(recording, ...flags);
      expect(result.status).toBe(1);
      expect(result.text).toMatch(/submission.*tick 1/i);
      expect(result.text).not.toContain('selfCheck PASS');
    }
  });

  it('reports the first differing state path without mistaking full coverage for agreement', () => {
    const recording = record('terminal');
    const state = worldStateOf({ worldSnapshot: recording.snapshots[0]!.snapshot });
    const resources = state['aoe2.playerResources'] as Array<[number, { food: number }]>;
    resources[0]![1].food++;
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck DIVERGED');
    expect(result.text).toContain('Coverage complete=yes');
    expect(result.text).toContain('Divergences state=1 events=0 executions=0');
    expect(result.text).toMatch(/First issue.*tick 1.*state.*playerResources.*food/);
  });

  it('identifies the earliest issue across executions, events and state endpoints', () => {
    const recording = record('ordinary');
    recording.executions.length = 0;
    const events: unknown[] = recording.ticks[1]!.events;
    events.push({ type: 'unexpected', data: {} });
    const state = worldStateOf({ worldSnapshot: recording.snapshots[0]!.snapshot });
    state['aoe2.unexpected'] = 3;
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('Divergences state=1 events=1 executions=1');
    expect(result.text).toMatch(/First issue.*tick 1.*execution/);
  });

  it.each([
    ['no-step', 'empty_horizon', 0, 0],
    ['no-payloads', 'no_payloads', 0, 0],
    ['tail', 'no_snapshot_segment', 1, 0],
    ['failure', 'failure_in_segment', 1, 1],
  ] as const)('refuses an unverified %s recording even when the engine reports no divergence', (mode, reason, checked, skipped) => {
    const result = inspect(record(mode), '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain(`Segments checked=${checked} skipped=${skipped}`);
    expect(result.text).toContain('Coverage complete=no');
    expect(result.text).toContain(reason);
    expect(result.text).not.toContain('selfCheck PASS');
    if (mode === 'tail' || mode === 'failure') expect(result.text).toMatch(/First issue.*tick 2/);
  });

  it('rejects an elapsed run without any comparison checkpoint', () => {
    const recording = record('ordinary');
    recording.snapshots.length = 0;
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain('Segments checked=0 skipped=0');
    expect(result.text).toMatch(/First issue.*tick 1.*no_snapshot_segment/);
  });

  it('reports a gapped tick log as an engine error without printing a success verdict', () => {
    const recording = record('ordinary');
    recording.ticks.pop();
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck ERROR');
    expect(result.text).toContain('Coverage unavailable');
    expect(result.text).toMatch(/First issue.*tick entries missing.*2/);
    expect(result.text).not.toContain('selfCheck PASS');
  });

  it('marks a recording truncated to its last durable checkpoint as incomplete', () => {
    const recording = record('tail');
    recording.metadata.incomplete = true;
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain('incomplete');
    expect(result.text).not.toContain('selfCheck PASS');
  });
});

function rejection(mode: 'single' | 'parked' | 'direct' | 'middle' = 'single'): ReplayBundle {
  let bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
  const unitId = findOwnedUnit(bridge, 1, 'villager').id;
  bridge.selectUnitsByIds([unitId]);
  if (mode !== 'single') {
    expect(bridge.setSelectionStance('aggressive')).toBe(true);
    bridge.step(300);
  }
  if (mode === 'single' || mode === 'parked') {
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    if (mode === 'parked') expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    const save = bridge.saveGame();
    const parked = worldStateOf(save)['aoe2.pendingHumanCommands'] as Array<{ data: { unitId: number } }>;
    parked[0]!.data.unitId = 99999;
    bridge = createSimulationBridge(undefined, { savedGame: save, renderProjection: 'on-read' });
  }
  const recorder = new SessionRecorder({ world: bridge.world });
  recorder.connect();
  if (mode === 'direct' || mode === 'middle') {
    const ids = mode === 'middle' ? [unitId, 99999] : [99999, unitId];
    for (const id of ids) bridge.world.submitWithResult('unit.move', { unitId: id, target: { x: 12, y: 18 } });
  }
  bridge.step(100);
  if (mode !== 'single') {
    recorder.takeSnapshot();
    bridge.world.submitWithResult('unit.move', { unitId, target: { x: 18, y: 8 } });
    bridge.step(200);
  }
  recorder.disconnect();
  const recording = recorder.toBundle() as unknown as ReplayBundle;
  const rejected = recording.commands[mode === 'middle' ? 1 : 0]!;
  expect(rejected.result).toMatchObject({ accepted: false, code: 'unit_not_found' });
  if (mode === 'single') expect(recording.executions).toEqual([]);
  return recording;
}

describe('replayed submission outcomes', () => {
  it.each(['parked', 'direct'] as const)('checks mixed %s moves by tick and order across checkpoint resets', (mode) => {
    const recording = rejection(mode);
    const [first, second] = recording.commands;
    expect(second!.result.accepted).toBe(true);
    recording.commands.reverse();
    const args = ['--verify', '--detail', '5', '1', '--ticks', '3,5,6'];
    const valid = inspect(recording, ...args);
    expect(valid.status, valid.text).toBe(0);
    expect(valid.text).toContain('Segments checked=2 skipped=0');
    expect(valid.text).toContain('DETAIL: owner 1 at tick 5');
    if (mode === 'parked') {
      const rejected = first!.result;
      first!.result = { ...second!.result, sequence: first!.sequence };
      second!.result = { ...rejected, sequence: second!.sequence };
      recording.executions[0]!.submissionSequence = first!.sequence;
    } else {
      [first!.data, second!.data] = [second!.data, first!.data];
    }
    const result = inspect(recording, ...args);
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*tick 3.*submission.*unit_not_found/);
    expect(result.text).not.toMatch(/selfCheck PASS|DETAIL:|Replay inspection:/);
  });

  it('distinguishes two rejection codes even with no execution', () => {
    const recording = rejection();
    recording.commands[0]!.result.code = 'invalid_target';
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*tick 0.*invalid_target.*unit_not_found/);
  });

  it('rejects a malformed result code without relying on observer exceptions', () => {
    const recording = rejection();
    Object.assign(recording.commands[0]!.result, { code: { toString: null } });
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*tick 0.*result/);
  });

  it('detects a missing middle rejection even when the first sequence is nonzero', () => {
    const recording = rejection('middle');
    expect(inspect(recording, '--verify').status).toBe(0);
    recording.commands.splice(1, 1);
    expect(recording.commands.map((command) => command.sequence)).toEqual([1, 3]);
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*submission sequence 2/);
  });

  it.each([false, true])('only expects outcomes in checked segments (incomplete=%s)', (incomplete) => {
    const recording = rejection('direct');
    recording.snapshots.pop();
    recording.metadata.persistedEndTick = 4;
    if (incomplete) recording.metadata.incomplete = true;
    const result = inspect(recording, '--verify');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain(incomplete ? 'source=incomplete' : 'no_snapshot_segment');
  });
});

describe('a single horizon for legacy live exports', () => {
  it('rejects an inconsistent range before a seek, including a stale header with a damaged tail', () => {
    const recording = record('ordinary');
    recording.metadata.endTick = -1;
    expect(inspect(recording, '--verify').text).toContain('Invalid replay tick bounds');
    recording.metadata.endTick = 0;
    recording.ticks[0] = { ...recording.ticks[0]!, tick: 23 };
    expect(inspect(recording, '--verify').text).toContain('tick entries missing');
  });

  it('includes the recorded tail beyond a stale positive end tick and the last checkpoint', () => {
    const recording = record('tail', 3);
    recording.metadata.endTick = 3;
    expect(recording.metadata.persistedEndTick).toBe(4);
    const result = inspect(recording, '--verify', '--ticks', '5');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain('Coverage complete=no horizon=(3,5] transitions=1/2');
    expect(result.text).toMatch(/First issue.*tick 5.*no_snapshot_segment/);
    expect(result.text).toMatch(/^\s*5 \|\s*1 \|/m);
    expect(result.text).not.toContain('openAt failed');
  });

  it('reproduces a parked checkpoint after a stale positive end and keeps nonzero command IDs', () => {
    const recording = record('parked', 3);
    recording.metadata.endTick = 3;
    expect(recording.metadata.persistedEndTick).toBe(5);
    expect(recording.commands[0]!.sequence).toBeGreaterThan(0);
    const result = inspect(recording, '--verify', '--ticks', '4,5');
    expect(result.status, result.text).toBe(0);
    expect(result.text).toContain('selfCheck PASS');
    expect(result.text).toContain('Coverage complete=yes horizon=(3,5] transitions=2/2');
    expect(result.text).not.toContain('openAt failed');
  });

  it('does not promote unpersisted ticks in an incomplete recording', () => {
    const recording = record('tail', 3);
    recording.metadata.endTick = 3;
    recording.metadata.incomplete = true;
    const result = inspect(recording, '--verify', '--ticks', '4,5');
    expect(result.status).toBe(1);
    expect(result.text).toContain('selfCheck UNVERIFIED');
    expect(result.text).toContain('horizon=(3,4] transitions=1/1');
    expect(result.text).toContain('source=incomplete');
    expect(result.text).toMatch(/^\s*5 \| openAt failed/m);
  });

  it('parses an omitted detail owner before another option and handles an invalid seek', () => {
    const recording = record('ordinary');
    const ok = inspect(recording, '--detail', '1', '--ticks', '2', '--verify');
    expect(ok.status).toBe(0);
    expect(ok.text).toContain('DETAIL: owner 2 at tick 1');
    const outOfRange = inspect(recording, '--verify', '--detail', '3');
    expect(outOfRange.status).toBe(1);
    expect(outOfRange.text).toMatch(/tick 3.*upper bound/i);
    expect(outOfRange.text).not.toContain('selfCheck PASS');
    for (const args of [['--detail', 'NaN'], ['--detail', '0', 'invalid'], ['--detail', '--ticks', '1']]) {
      expect(inspect(recording, ...args).status).toBe(2);
    }
  });
});

describe('strict verification covers every recorded row', () => {
  it('refuses a second endpoint before printing data the engine did not compare', () => {
    const recording = record('ordinary');
    const duplicate = structuredClone(recording.snapshots[0]!);
    const resources = worldStateOf({ worldSnapshot: duplicate.snapshot })['aoe2.playerResources'] as
      Array<[number, { food: number }]>;
    resources[0]![1].food = 890123;
    recording.snapshots.push(duplicate);
    const result = inspect(recording, '--verify', '--ticks', '2');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*tick 2.*duplicate checkpoint/i);
    expect(result.text).not.toMatch(/selfCheck PASS|890123/);
  });

  it.each([
    'duplicate tick', 'absent events', 'duplicate initial checkpoint', 'checkpoint after end',
    'checkpoint identity', 'initial identity', 'early tick', 'late execution', 'early execution',
  ])('refuses invalid evidence (%s)', (kind) => {
    const recording = record('ordinary');
    const first = recording.ticks[0]!;
    const last = recording.snapshots[0]!;
    const exec = recording.executions[0]!;
    if (kind === 'duplicate tick') {
      const duplicate = structuredClone(first);
      const events: unknown[] = duplicate.events;
      events.push({ type: 'unexpected', data: {} });
      recording.ticks.unshift(duplicate);
    } else if (kind === 'absent events') {
      expect(first.events).toEqual([]);
      Reflect.deleteProperty(first, 'events');
    } else if (kind === 'duplicate initial checkpoint') {
      recording.snapshots.unshift({ tick: 0, snapshot: structuredClone(recording.initialSnapshot) });
    } else if (kind === 'checkpoint after end') {
      recording.snapshots.push({ tick: 3, snapshot: { ...last.snapshot, tick: 3 } });
    } else if (kind === 'checkpoint identity') {
      last.snapshot.tick--;
    } else if (kind === 'initial identity') {
      recording.initialSnapshot.tick++;
    } else if (kind === 'early tick') {
      recording.ticks.unshift({ ...first, tick: 0 });
    } else {
      recording.executions.push({ ...exec, tick: kind === 'late execution' ? 3 : 0 });
    }
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).not.toContain('selfCheck PASS');
    expect(result.text).toMatch(/First issue.*(tick|checkpoint|events|execution)/i);
  });

  it('accepts a genuine rejection without inventing an execution', () => {
    const result = inspect(rejection(), '--verify');
    expect(result.status, result.text).toBe(0);
    expect(result.text).toContain('selfCheck PASS');
    expect(result.text).toContain('Segments checked=1 skipped=0');
  });

  it('checks sequence chronology across ticks rather than the storage order of command rows', () => {
    const recording = record('parked', 3);
    recording.commands.reverse();
    expect(inspect(recording, '--verify').status).toBe(0);
    for (const command of recording.commands) {
      const execution = recording.executions.find((entry) => entry.tick === command.submissionTick + 1)!;
      const swapped = command.submissionTick === 3 ? 12 : 11;
      command.sequence = command.result.sequence = execution.submissionSequence = swapped;
    }
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*submission.*sequence/i);
  });

  it('checks execution order for two same-type commands on a single tick', () => {
    const recording = record('waypoints');
    expect(recording.executions.map((entry) => entry.commandType)).toEqual(['unit.move', 'unit.move']);
    expect(inspect(recording, '--verify').status).toBe(0);
    const [first, second] = recording.executions;
    [first!.submissionSequence, second!.submissionSequence] = [second!.submissionSequence, first!.submissionSequence];
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/First issue.*execution/i);
  });

  it.each([2, 5, 6])('a sole submission at tick %i cannot verify transitions (3,5]', (tick) => {
    const recording = record('no-payloads', 3);
    const outside = rejection().commands[0]!;
    outside.submissionTick = tick;
    outside.result.tick = tick;
    recording.commands.push(outside);
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).toMatch(/submission.*outside/i);
    expect(result.text).not.toContain('selfCheck PASS');
  });

  it.each([
    'rejection with an execution', 'missing result', 'result tick', 'result sequence', 'result type',
    'duplicate submission', 'orphan execution', 'extra execution', 'wrong execution type',
    'wrong execution tick', 'unlinked execution', 'invalid result flag', 'missing execution',
  ])('rejects contradictory command evidence (%s)', (kind) => {
    const recording = record('parked');
    const command = recording.commands[1]!;
    const execution = recording.executions[1]!;
    switch (kind) {
      case 'rejection with an execution':
        Object.assign(command.result, { accepted: false, code: 'unit_not_found' });
        break;
      case 'missing result': Reflect.deleteProperty(command, 'result'); break;
      case 'result tick': command.result.tick++; break;
      case 'result sequence': command.result.sequence++; break;
      case 'result type': command.result.commandType = 'unit.stance'; break;
      case 'duplicate submission':
        command.sequence = command.result.sequence = execution.submissionSequence = recording.commands[0]!.sequence;
        break;
      case 'orphan execution': execution.submissionSequence = 99999; break;
      case 'extra execution': recording.executions.push({ ...execution }); break;
      case 'wrong execution type': execution.commandType = 'unit.stance'; break;
      case 'wrong execution tick': execution.tick--; break;
      case 'unlinked execution': execution.submissionSequence = null; break;
      case 'invalid result flag': Reflect.deleteProperty(command.result, 'accepted'); break;
      case 'missing execution': recording.executions.pop(); break;
    }
    const result = inspect(recording, '--verify');
    expect(result.status, result.text).toBe(1);
    expect(result.text).not.toContain('selfCheck PASS');
    expect(result.text).toMatch(/First issue.*(submission|execution|result)/i);
  });
});
