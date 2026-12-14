import { SessionRecorder, SessionReplayer } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createRecordingService } from '../../src/game/recording/RecordingService';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { makeReplayBridge } from '../../src/game/simulation/replay/makeReplayBridge';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { findOwnedUnit } from './replayCommandHelpers';

const SLOT = 'aoe2.pendingHumanCommands';

function setup() {
  const bridge = createSimulationBridge('unit-repair-fixture');
  bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
  return bridge;
}

const replay = (bundle: ReplayBundle) => SessionReplayer.fromBundle(bundle, {
  worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
  advance: createReplayAdvance(bundle),
});

describe('human command snapshot and recording boundaries', () => {
  it.each(['before input', 'between input and tick', 'after tick'])('connects %s, without duplicate execution on replay or scrub', (when) => {
    const bridge = setup();
    const recorder = new SessionRecorder({ world: bridge.world, terminalSnapshot: false, snapshotInterval: 2 });
    if (when === 'before input') recorder.connect();
    expect(bridge.issueMoveCommand(1.5, 1)).toBe(false);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    if (when === 'between input and tick') recorder.connect();
    bridge.step(100);
    if (when === 'after tick') recorder.connect();
    const firstTick = bridge.world.serialize();
    // The engine cannot replay past a start snapshot with zero payloads.
    // A later order also verifies that post-execution recordings continue.
    expect(bridge.setSelectionStance('no-attack')).toBe(true);
    bridge.step(200);
    const lastTick = bridge.world.serialize();
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    const moves = bundle.commands.filter(({ type }) => type === 'unit.move');
    expect(moves.map(({ submissionTick }) => submissionTick)).toEqual(when === 'after tick' ? [] : [0, 0]);
    expect(bundle.executions.filter(({ commandType }) => commandType === 'unit.move')).toHaveLength(moves.length);
    expect(worldStateOf({ worldSnapshot: bundle.initialSnapshot })[SLOT]).toHaveLength(when === 'between input and tick' ? 2 : 0);
    const player = replay(bundle);
    expect(player.openAt(1).serialize()).toEqual(firstTick);
    expect(player.openAt(3).serialize()).toEqual(lastTick);
    expect(bundle.commands.filter(({ type }) => type === 'unit.stance')).toHaveLength(1);
    expect(player.selfCheck()).toMatchObject({ ok: true, skippedSegments: [] });

    let current = bridge;
    let frame: FrameRequestCallback;
    const controller = createReplayController({
      scheduler: {
        request(callback) { frame = callback; return 1; },
        cancel() {},
      },
      isLivePaused: () => false,
      bridgeCell: { current: () => current, replace: (replacement) => { current = replacement; } },
    });
    controller.enterReplay(bundle);
    expect(current.world.getState(SLOT)).toEqual(worldStateOf({ worldSnapshot: bundle.initialSnapshot })[SLOT]);
    // Normal playback submits through ReplayController, while scrub/openAt
    // uses the engine replayer. Both must agree at the same tick.
    controller.play();
    frame!(0);
    frame!(100);
    if (when !== 'after tick') expect(current.world.serialize()).toEqual(firstTick);
    frame!(200);
    if (when !== 'after tick') frame!(300);
    expect(controller.isPlaying()).toBe(false);
    expect(current.world.serialize()).toEqual(lastTick);
    controller.scrubTo(1);
    expect(current.world.serialize()).toEqual(firstTick);
    controller.scrubTo(3);
    expect(current.world.serialize()).toEqual(lastTick);
    controller.scrubTo(bundle.metadata.startTick);
    expect(current.world.getState(SLOT)).toEqual(worldStateOf({ worldSnapshot: bundle.initialSnapshot })[SLOT]);
    controller.exitReplay();
    expect(current).toBe(bridge);
  });

  it('cannot open, close or export a session in a listener partway through submission', async () => {
    const bridge = setup();
    const active = createRecordingService({ world: bridge.world, inMemoryOnly: true });
    const next = createRecordingService({ world: bridge.world, inMemoryOnly: true });
    await active.start();
    const attempts: Promise<unknown>[] = [];
    let bundleError: unknown;
    bridge.world.onCommandResult(() => {
      if (attempts.length > 0) return;
      try { active.bundle(); } catch (error) { bundleError = error; }
      attempts.push(next.start(), active.stop(), active.exportBundle());
    });
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    bridge.step(100);
    const results = await Promise.allSettled(attempts);
    expect(String(bundleError)).toMatch(/command transfer/i);
    expect(results).toHaveLength(3);
    for (const result of results) {
      expect(result.status === 'rejected' && String(result.reason)).toMatch(/command transfer/i);
    }
    expect(active.bundle()?.commands).toHaveLength(2);
    expect(next.bundle()).toBeNull();
    await active.stop();
  });

  it('a recording ending while paused keeps the pending snapshot and invents no submission', () => {
    const bridge = setup();
    const recorder = new SessionRecorder({ world: bridge.world });
    recorder.connect();
    bridge.setPaused(true);
    bridge.issueMoveCommand(12, 18);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    expect(bundle.commands).toEqual([]);
    expect(bundle.executions).toEqual([]);
    expect(bundle.metadata.endTick).toBe(0);
    expect(replay(bundle).openAt(0).getState(SLOT)).toHaveLength(1);
    expect(() => replay(bundle).openAt(1)).toThrow();
  });

  it('cross-checks a recording opened between an admission and its first submission', () => {
    const bridge = setup();
    bridge.issueMoveCommand(12, 18);
    const recorder = new SessionRecorder({ world: bridge.world });
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    expect(createReplayAdvance(bundle)).toBeTypeOf('function');
    (worldStateOf({ worldSnapshot: bundle.initialSnapshot })[SLOT] as
      Array<{ data: { target: { x: number } } }>)[0]!.data.target.x++;
    expect(() => createReplayAdvance(bundle)).toThrow(/submission.*tick 0/i);
  });

  it('the engine checks old recording segments without adding a human order slot', () => {
    const bridge = setup();
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: 1 });
    recorder.connect();
    bridge.issueMoveCommand(12, 18);
    bridge.step(200);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    for (const worldSnapshot of [bundle.initialSnapshot, ...bundle.snapshots.map(({ snapshot }) => snapshot)]) {
      delete worldStateOf({ worldSnapshot })[SLOT];
    }
    const player = replay(bundle);
    expect(player.selfCheck()).toMatchObject({ ok: true, checkedSegments: 2, skippedSegments: [] });
    expect(player.openAt(2).getState(SLOT)).toBeUndefined();
  });

  it('replaying an old snapshot keeps it free of new keys, even after saving the replay as a live game', () => {
    const bridge = setup();
    const snapshot = bridge.world.serialize();
    delete worldStateOf({ worldSnapshot: snapshot })[SLOT];
    const legacy = createReplayWorldOnly(snapshot);
    expect(legacy.getState(SLOT)).toBeUndefined();
    const viewer = makeReplayBridge(legacy);
    const saved = viewer.saveGame();
    expect(saved.schema).toBe(3);
    expect(worldStateOf(saved)[SLOT]).toEqual([]);
    expect(legacy.getState(SLOT)).toBeUndefined();
    legacy.step();
    expect(legacy.getState(SLOT)).toBeUndefined();
    viewer.disposeReplayRenderAdapter();
  });

  it('records a late validation failure once, with no handler execution or admission-only rejection', () => {
    const bridge = setup();
    expect(bridge.issueMoveCommand(1.5, 1)).toBe(false);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    const save = bridge.saveGame();
    // Structurally sound but the source entity no longer exists. Let the
    // real validator reject this in both worlds, with no test-only override.
    (worldStateOf(save)[SLOT] as Array<{ data: { unitId: number } }>)[0]!.data.unitId = 99999;
    const game = createSimulationBridge(undefined, { savedGame: save });
    const recorder = new SessionRecorder({ world: game.world, terminalSnapshot: false, snapshotInterval: 2 });
    recorder.connect();
    game.step(300);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    expect(bundle.commands.filter(({ type }) => type === 'unit.move')).toMatchObject([
      { type: 'unit.move', submissionTick: 0, result: { accepted: false, code: 'unit_not_found' } },
    ]);
    expect(bundle.executions.filter(({ commandType }) => commandType === 'unit.move')).toHaveLength(0);
    expect(replay(bundle).openAt(3).serialize()).toEqual(game.world.serialize());
    expect(replay(bundle).selfCheck()).toMatchObject({ ok: true, skippedSegments: [] });
  });
});
