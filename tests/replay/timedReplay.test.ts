import { SessionRecorder } from 'civ-engine';
import { expect, it } from 'vitest';

import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';

it('keeps a custom clock through linear play and seeking, scoped to the selected recording', () => {
  const live = createSimulationBridge('default-seed', { gameLength: 35 });
  live.step(1200);
  const recorder = new SessionRecorder({ world: live.world, snapshotInterval: 6 });
  recorder.connect();
  live.step(2300);
  const before = live.world.serialize();
  live.step(100);
  const finish = live.world.serialize();
  recorder.disconnect();
  const recorded = recorder.toBundle() as unknown as ReplayBundle;
  // Exclude the last snapshot. Seeking must actually execute the deciding tick.
  const bundle = { ...recorded, snapshots: recorded.snapshots.filter(s => s.tick < 36) };
  expect(live.getMatchState().winCondition).toBe('score');
  const game = createSimulationBridge('default-seed');
  let current = game;
  const frames: FrameRequestCallback[] = [];
  const replay = createReplayController({
    isLivePaused: () => false,
    bridgeCell: { current: () => current, replace: bridge => { current = bridge; } },
    scheduler: { request(callback) { frames.push(callback); return 1; }, cancel() { frames.length = 0; } },
  });
  const source = JSON.stringify(bundle);

  try {
    replay.enterReplay(bundle, 35, { gameLength: 35 });
    expect(current.world.serialize()).toEqual(before);
    replay.stepForward();
    expect(current.world.serialize()).toEqual(finish);
    replay.scrubTo(12);
    replay.commitPendingScrub();
    replay.play();
    for (let i = 0; i <= 24; i++) frames.shift()!(i * 100);
    expect(current.world.serialize()).toEqual(finish);

    replay.enterReplay(bundle, 36, { gameLength: 100 });
    expect(current.getMatchState().outcome).toBe('running');
    const untouched = current;
    expect(() => replay.enterReplay(bundle, 36, { gameLength: 2.5 })).toThrow(/tick/i);
    expect(current).toBe(untouched);
    replay.enterReplay(bundle, 36, { gameLength: 35 });
    expect(current.world.serialize()).toEqual(finish);
    expect(JSON.stringify(bundle)).toBe(source);
  } finally { replay.exitReplay(); }
  expect(current).toBe(game);
});
