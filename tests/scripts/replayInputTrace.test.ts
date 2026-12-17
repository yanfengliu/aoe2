import { SessionRecorder } from 'civ-engine';
import { expect, it } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { inspect } from './replayInspectHelper';

const slot = 'aoe2.pendingHumanCommands';
const output = 'aoe2HumanQueueOutput';

function setup() {
  const bridge = createSimulationBridge('unit-repair-fixture', { renderProjection: 'on-read' });
  const unitId = findOwnedUnit(bridge, 1, 'villager').id;
  bridge.selectUnitsByIds([unitId]);
  return { bridge, unitId };
}

function record(when: 'between' | 'saved' | 'checkpoint' | 'initial' | 'direct') {
  const { bridge, unitId } = setup();
  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
  if (when !== 'initial') {
    recorder.connect();
    bridge.step(100);
  }
  if (when === 'direct') {
    for (const id of [99999, unitId]) {
      const result = bridge.world.submitWithResult('unit.move', { unitId: id, target: { x: 12, y: 18 } });
      expect(result.accepted).toBe(id === unitId);
    }
  } else {
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    if (when === 'saved') expect(worldStateOf(bridge.saveGame())[slot]).toHaveLength(1);
    if (when === 'checkpoint') recorder.takeSnapshot();
    if (when === 'initial') recorder.connect();
  }
  bridge.step(300);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  expect(bundle.commands.some(c => c.type === 'unit.move')).toBe(true);
  return bundle;
}

it.each(['between', 'saved', 'checkpoint', 'initial', 'direct'] as const)(
  'reconstructs the queue output without knowing who submitted the move (%s)', when => {
    const bundle = record(when);
    const trace = inspect(bundle, '--trace');
    expect(trace.status, trace.text).toBe(0);
    expect(bundle.metadata.registration?.systems.some(s => s.name === output)).toBe(true);
    expect(bundle.ticks.length).toBeGreaterThan(2);
    for (const { diff } of bundle.ticks) expect(diff.state.set[slot]).toEqual([]);
  });

it.each(['between', 'saved', 'initial', 'checkpoint'] as const)(
  'matches the task cancellation when a Monk is ordered to walk (%s)', when => {
    const bridge = createSimulationBridge('redemption-buildings-fixture');
    const monk = findOwnedUnit(bridge, 1, 'monk');
    const house = bridge.getEconomyState().buildings.find(b => b.buildingType === 'house')!;
    bridge.selectUnitsByIds([monk.id]);
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    bridge.step(100);
    expect(bridge.world.getState('aoe2.monkTasks')).toHaveLength(1);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
    if (when !== 'initial') {
      recorder.connect();
      bridge.step(100);
    }
    expect(bridge.issueContextCommand(12, 19)).toBe(true);
    expect(bridge.world.getState('aoe2.monkTasks')).toEqual([]);
    if (when === 'saved') bridge.saveGame();
    if (when === 'initial') recorder.connect();
    if (when === 'checkpoint') recorder.takeSnapshot();
    bridge.step(200);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    const trace = inspect(bundle, '--trace');
    expect(trace.status, trace.text).toBe(0);
    expect(bundle.ticks.at(-2)?.diff.state.set['aoe2.monkTasks']).toEqual([]);
    expect(bundle.ticks.at(-1)?.diff.state.set).not.toHaveProperty(['aoe2.monkTasks']);
  });

it('reproduces an initial order rejected when the actor is gone', () => {
  const { bridge } = setup();
  expect(bridge.issueMoveCommand(12, 18)).toBe(true);
  const savedGame = bridge.saveGame();
  const pending = worldStateOf(savedGame)[slot] as { data: { unitId: number } }[];
  pending[0]!.data.unitId = 99999;
  const restored = createSimulationBridge(undefined, { savedGame });
  const recorder = new SessionRecorder({ world: restored.world, snapshotInterval: null });
  recorder.connect();
  restored.step(200);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  expect(bundle.commands[0]?.result.code).toBe('unit_not_found');
  const trace = inspect(bundle, '--trace');
  expect(trace.status, trace.text).toBe(0);
});

it('detects a deleted queue write even when every checkpoint matches', () => {
  const bundle = record('between');
  delete bundle.ticks[1]!.diff.state.set[slot];
  expect(inspect(bundle, '--verify').status).toBe(0);
  const trace = inspect(bundle, '--trace');
  expect(trace.status, trace.text).toBe(1);
  expect(trace.text).toContain('tick 2 | tick diff state.set.' + slot + ' (replayed only)');
});

it('checks old recordings with their original sparse output and flags additional writes', () => {
  const bundle = record('direct');
  const registration = bundle.metadata.registration!;
  const systems = registration.systems.filter(s => s.name !== output);
  expect(systems).toHaveLength(registration.systems.length - 1);
  const old = { ...bundle, metadata: { ...bundle.metadata, registration: { ...registration, systems } } };
  for (const { diff } of old.ticks) {
    delete diff.state.set[slot];
    delete diff.state.set['aoe2.monkTasks'];
  }
  const baseline = inspect(old, '--trace');
  expect(baseline.status, baseline.text).toBe(0);
  const early = { ...old, metadata: { ...old.metadata, registration: undefined } };
  const withoutManifest = inspect(early, '--trace');
  expect(withoutManifest.status, withoutManifest.text).toBe(0);
  old.ticks[1]!.diff.state.set[slot] = [];
  const extra = inspect(old, '--trace');
  expect(extra.status, extra.text).toBe(1);
  expect(extra.text).toContain('tick 2 | tick diff state.set.' + slot + ' (recorded only)');
});
