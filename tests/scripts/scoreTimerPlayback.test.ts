import { SessionRecorder } from 'civ-engine';
import { expect, it } from 'vitest';

import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { inspect } from './replayInspectHelper';

function record(seed = 'default-seed', gameLength?: number) {
  const live = createSimulationBridge(seed, { gameLength });
  live.step(1200);
  // The fixed scenarios disable AI. Record a real human command so the
  // verifier has input to replay even in those otherwise silent matches.
  if (seed.startsWith('score-timer-')) {
    const hall = live.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    expect(live.selectEntityById(hall.id)).toBe(true);
    expect(live.issueContextCommand(14, 11)).toBe(true);
  }
  const save = live.saveGame();
  const recorder = new SessionRecorder({ world: live.world, snapshotInterval: 5, terminalSnapshot: true });
  recorder.connect();
  live.step(2000);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  return { bundle, save, finish: live.world.serialize() };
}

it('restores an explicitly supplied absolute timer when resuming partway through a match', () => {
  const { save, finish } = record('default-seed', 31);
  const resumed = createSimulationBridge(undefined, { savedGame: save, gameLength: 31 });
  resumed.step(2000);
  expect(resumed.world.serialize()).toEqual(finish);
});

it.each(['victory', 'draw', 'defeat'])('restores the built-in %s scenario clock on load and replay', outcome => {
  const { bundle, save, finish } = record(`score-timer-${outcome}-fixture`);
  const resumed = createSimulationBridge(undefined, { savedGame: save });
  resumed.step(2000);
  expect(resumed.world.serialize()).toEqual(finish);
  expect(inspect(bundle, '--verify')).toMatchObject({ status: 0, text: expect.stringContaining('selfCheck PASS') });
});

it('distinguishes an overridden fixture timer from a resumed match without a timer', () => {
  const { bundle } = record('score-timer-victory-fixture', 60);
  const game = createSimulationBridge('default-seed');
  let current = game;
  const replay = createReplayController({
    isLivePaused: () => false,
    bridgeCell: { current: () => current, replace: next => { current = next; } },
  });
  // Old builds dropped the timer on load. Through tick 32 the world in
  // this recording is identical with the timer off or not yet due. The
  // original registration list distinguishes these two cases.
  const registration = bundle.metadata.registration!;
  const systems = registration.systems.filter(s => s.name !== 'prototypeScoreTimer');
  expect(systems).toHaveLength(registration.systems.length - 1);
  const untimed = {
    ...bundle, metadata: { ...bundle.metadata, registration: { ...registration, systems } },
  };
  try {
    replay.enterReplay(bundle, 31, { gameLength: 60 });
    expect(current.getMatchState().outcome).toBe('running');
    expect(inspect(bundle, '--verify', '--game-length', '60').status).toBe(0);
    expect(inspect(bundle, '--verify').status).toBe(1);
    replay.enterReplay(untimed, 31);
    expect(current.getMatchState().outcome).toBe('running');
    expect(inspect(untimed, '--verify').status).toBe(0);
    expect(inspect(untimed, '--verify', '--game-length', '30').status).toBe(2);
  } finally { replay.exitReplay(); }
});

it('verifies and samples a timed playtest only with its original absolute tick limit', () => {
  const { bundle } = record('default-seed', 31);
  const checked = inspect(bundle, '--detail', '31', '--game-length', '31', '--verify', '--ticks', '12,32');
  expect(checked.text).toContain('selfCheck PASS');
  expect(checked.text).toContain('horizon=(12,32] transitions=20/20');
  expect(checked.text).toContain('DETAIL:');
  expect(checked.status).toBe(0);
  const wrong = inspect(bundle, '--verify', '--game-length', '32');
  expect(wrong.status).toBe(1);
  expect(wrong.text).not.toContain('selfCheck PASS');
});

it('does not infer a timer from the end of a partial recording or its last result', () => {
  const { bundle } = record('default-seed', 500);
  for (const flags of [['--verify'], ['--ticks', '14'], ['--detail', '14']]) {
    const missing = inspect(bundle, ...flags);
    expect(missing.status).toBe(1);
    expect(missing.text).toMatch(/--game-length/);
    expect(missing.text).not.toMatch(/selfCheck PASS|DETAIL:|Replay inspection:/);
  }
  expect(inspect(bundle, '--verify', '--game-length', '500').status).toBe(0);
});

it('rejects malformed, duplicate and unregistered game lengths', () => {
  const { bundle } = record('default-seed', 31);
  for (const args of [[], ['-1'], ['0'], ['1.5'], ['1e3'], ['9007199254740992'], ['31', '--game-length', '31']]) {
    expect(inspect(bundle, '--verify', '--game-length', ...args).status, args.join(' ')).toBe(2);
  }
  const untimed = record().bundle;
  const invalid = inspect(untimed, '--game-length', '31', '--verify');
  expect(invalid.status).toBe(2);
  expect(invalid.text).toContain('--game-length');
  expect(inspect(untimed, '--verify').status).toBe(0);
});
