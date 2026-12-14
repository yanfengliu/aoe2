import { SessionRecorder } from 'civ-engine';
import { expect, it } from 'vitest';

import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { worldStateOf } from '../simulation/saveBlobTestUtils';

it('playing through ongoing age research keeps the AI job split in sync with a direct seek', () => {
  // The Feudal upgrade spans several decisions and four checkpoint boundaries.
  // The live AI balances for a different resource mix once it has paid for the age.
  const opening = createSimulationBridge('default-seed');
  const hall = opening.getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!;
  const save = opening.saveGame();
  worldStateOf(save)['aoe2.productionQueues'] = [[hall.id, [{
    kind: 'technology', label: 'feudal-age', technologyType: 'feudal-age',
    remainingTicks: 85, totalTicks: 1300, isBlocked: false,
  }]]];
  const live = createSimulationBridge(undefined, { savedGame: save });
  const recorder = new SessionRecorder({ world: live.world, snapshotInterval: 20 });
  recorder.connect();
  live.step(3100);
  const decision = live.world.serialize();
  const decisionAI = structuredClone(live.world.getState('aoe2.aiStates'));
  live.step(6000);
  const finish = live.world.serialize();
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  let current = live;
  const frames: FrameRequestCallback[] = [];
  const replay = createReplayController({
    isLivePaused: () => false,
    bridgeCell: { current: () => current, replace: next => { current = next; } },
    scheduler: { request(callback) { frames.push(callback); return 1; }, cancel() { frames.length = 0; } },
  });

  try {
    replay.enterReplay(bundle, 31);
    expect(current.world.serialize()).toEqual(decision);
    replay.scrubTo(0);
    replay.commitPendingScrub();
    replay.play();
    for (let t = 0; t <= 91; t++) {
      frames.shift()!(t * 100);
      if (t === 31) {
        expect(replay.currentTick).toBe(31);
        expect(current.world.getState('aoe2.aiStates')).toEqual(decisionAI);
        expect(current.world.serialize()).toEqual(decision);
      }
    }
    expect(current.world.serialize()).toEqual(finish);
    expect(current.getEconomyState().ages[2]).toBe('feudal-age');
  } finally { replay.exitReplay(); }
});
