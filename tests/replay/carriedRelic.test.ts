import { SessionRecorder, SessionReplayer, type SessionBundle } from 'civ-engine';
import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GameCommands, GameEvents } from '../../src/game/simulation/bridge/pureHelpers';
import { CARRIED_MONK_CELL, MONK_CARRIED_RELIC_SEED } from '../../src/game/simulation/fixtures/monkRelics';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { makeReplayBridge } from '../../src/game/simulation/replay/makeReplayBridge';

it('keeps the relic on its carrier in replay and hides both outside sight', () => {
  const game = createSimulationBridge(MONK_CARRIED_RELIC_SEED);
  const { resources, units } = game.getEconomyState();
  const monk = units.find(u => u.unitType === 'monk' && u.x === CARRIED_MONK_CELL.x)!;
  const relic = resources.find(r => r.resourceType === 'relic')!;
  const recorder = new SessionRecorder({
    world: game.world, snapshotInterval: null, terminalSnapshot: false,
    sourceKind: 'session', sourceLabel: 'carried-relic',
  });
  recorder.connect();
  try {
    expect(game.selectEntityById(monk.id)).toBe(true);
    expect(game.issueContextCommandAtEntity(relic.id)).toBe(true);
    expect(game.issueMoveCommand(24, 16, { queue: true })).toBe(true);
    for (let i = 0; i < 56; i++) game.step(100);
  } finally {
    recorder.disconnect();
  }
  const bundle = recorder.toBundle() as unknown as SessionBundle<GameEvents, GameCommands>;
  const replayer = SessionReplayer.fromBundle(bundle, { worldFactory: s => createReplayWorldOnly(s), skipRegistrationCheck: true });
  const read = (fogOwner: number) => {
    const replay = makeReplayBridge(replayer.openAt(bundle.metadata.endTick), { fogOwner });
    return replay.getRenderState().entities.filter(e => e.id === monk.id || e.id === relic.id);
  };
  expect(read(1)).toMatchObject([{ id: monk.id, haul: 'relic' }]);
  expect(read(2)).toEqual([]);
});
