import { SessionRecorder, SessionReplayer } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { findOwnedUnit } from './replayCommandHelpers';

const slot = 'aoe2.pendingHumanCommands';

function record(mode: 'terminal' | 'intermediate', actor: 'militia' | 'monk' = 'militia') {
  const seed = actor === 'militia' ? 'auto-aggro-idle-militia-in-vision-fixture' : 'redemption-buildings-fixture';
  const bridge = createSimulationBridge(seed);
  const unit = findOwnedUnit(bridge, 1, actor);
  bridge.selectUnitsByIds([unit.id]);
  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
  recorder.connect();
  if (actor === 'militia') {
    expect(bridge.setSelectionStance('aggressive')).toBe(true);
  } else {
    const house = bridge.getEconomyState().buildings.find((b) => b.buildingType === 'house')!;
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
  }
  bridge.step(100);
  bridge.setPaused(true);
  if (actor === 'militia') {
    expect(bridge.pendingCommands).toMatchObject([{ type: 'unit.attack', data: { auto: true, unitId: unit.id } }]);
  } else {
    expect(bridge.world.getState('aoe2.monkTasks')).toHaveLength(1);
  }
  expect(bridge.issueContextCommand(12, 19)).toBe(true);
  expect(bridge.pendingCommands).toEqual([]);
  if (actor === 'monk') expect(bridge.world.getState('aoe2.monkTasks')).toEqual([]);
  if (mode === 'intermediate') {
    recorder.takeSnapshot();
    bridge.setPaused(false);
    bridge.step(100);
  }
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  const frame = bundle.snapshots.find(({ tick }) => tick === 1)!.snapshot;
  const state = worldStateOf({ worldSnapshot: frame });
  expect(state[slot]).toHaveLength(1);
  return { bundle, bridge, frame, state };
}

function player(bundle: ReplayBundle) {
  return SessionReplayer.fromBundle(bundle, {
    worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
    advance: createReplayAdvance(bundle),
  });
}

describe('between-tick input on a paused recording checkpoint', () => {
  it.each(['terminal', 'intermediate'] as const)('normal playback and scrubbing show the same %s order without executing it early', (mode) => {
    const { bridge, frame, bundle } = record(mode);
    const frames: FrameRequestCallback[] = [];
    let current = bridge;
    const controller = createReplayController({
      isLivePaused: () => mode === 'terminal',
      scheduler: {
        request(callback) { frames.push(callback); return 1; },
        cancel() {},
      },
      bridgeCell: { current: () => current, replace: (next) => { current = next; } },
    });
    controller.enterReplay(bundle);
    const seen: string[] = [];
    current.world.onCommandExecution(({ commandType }) => { seen.push(commandType); });
    controller.play();
    frames.shift()!(0);
    frames.shift()!(100);
    expect(current.getDebugSnapshot()).toMatchObject({ pendingHumanCommands: 1, pendingSystemCommands: 0 });
    expect(current.world.serialize()).toEqual(frame);
    expect(seen).toEqual(['unit.stance']);
    if (mode === 'intermediate') {
      frames.shift()!(200);
      expect(seen).toEqual(['unit.stance', 'unit.context']);
      expect(current.world.serialize()).toEqual(bridge.world.serialize());
    }
    controller.scrubTo(1);
    expect(current.world.serialize()).toEqual(frame);
    const restored = createSimulationBridge(undefined, { savedGame: current.saveGame() });
    const resumed: string[] = [];
    restored.world.onCommandExecution(({ commandType }) => { resumed.push(commandType); });
    restored.step(100);
    expect(resumed).toEqual(['unit.context']);
    expect(restored.getDebugSnapshot().pendingHumanCommands).toBe(0);
    controller.exitReplay();
    expect(current).toBe(bridge);
  });

  it.each(['militia', 'monk'] as const)('checks actual engine results across an unsubmitted %s order', (actor) => {
    const { bundle, frame } = record('terminal', actor);
    expect(bundle.commands).toHaveLength(1);
    const replay = player(bundle);
    expect(replay.openAt(1).serialize()).toEqual(frame);
    const result = replay.selfCheck();
    expect(result.stateDivergences.map((d) => d.firstDifferingPath)).toEqual([]);
    expect(result).toMatchObject({ ok: true, checkedSegments: 1, skippedSegments: [] });
  });

  it('detects changed simulation output even when there is a pending terminal order', () => {
    const { bundle, state } = record('terminal');
    const resources = state['aoe2.playerResources'] as Array<[number, { food: number }]>;
    resources[0]![1].food++;
    const result = player(bundle).selfCheck();
    expect(result.ok).toBe(false);
    expect(result.stateDivergences[0]?.firstDifferingPath).toContain('playerResources');
  });

  it('refuses a checkpoint that contradicts its later recorded submission', () => {
    const { bundle, state } = record('intermediate');
    expect(player(bundle).selfCheck()).toMatchObject({ ok: true, checkedSegments: 2 });
    (state[slot] as Array<{ data: { target: { x: number } } }>)[0]!.data.target.x++;
    expect(() => player(bundle).selfCheck()).toThrow(/submission.*tick 1/i);
  });

  it('refuses an unsubmitted terminal order that cannot be admitted', () => {
    const { bundle, state } = record('terminal');
    (state[slot] as Array<{ data: { unitId: number } }>)[0]!.data.unitId = 99999;
    expect(() => player(bundle).selfCheck()).toThrow(/admission.*tick 1/i);
  });
});
