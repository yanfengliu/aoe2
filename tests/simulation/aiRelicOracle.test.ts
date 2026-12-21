import { expect, it } from 'vitest';
import type { Position } from 'civ-engine';
import {
  monkCarriedRelicCodec, monkTasksCodec, relicsInMonasteryCodec,
} from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createRelicOracle, slot } from './aiRelicsSelfPlay.helpers';
import { asSchema2Blob } from './saveBlobTestUtils';

it('requires the right order even when a nearby AI pickup can be deposited in a single step', () => {
  const seed = 'ai-monk-known-relic-fixture';
  const start = createSimulationBridge(seed, { forceAiForOwners: new Set([1]) });
  const home = start.getEconomyState().buildings.find((b) => b.buildingType === 'monastery')!;
  const monk = start.getEconomyState().units.find((u) => u.unitType === 'monk')!;
  const savedGame = asSchema2Blob(start.saveGame());
  // Walk one cell east to reach the relic. Stand just below the east edge
  // of the 2x2 Monastery to complete the following deposit in one tick.
  const { components } = savedGame.worldSnapshot as unknown as { components: { position: [number, Position][] } };
  Object.assign(components.position.find(([id]) => id === home.id)![1], { x: monk.x, y: monk.y - 2 });
  const bridge = createSimulationBridge(seed, { savedGame, forceAiForOwners: new Set([monk.owner]), renderProjection: 'on-read' });
  const oracle = createRelicOracle(bridge);
  // The negative control sees the same match and store changes but a
  // different owner on the queued deposit. Leave the real queue untouched.
  const copy = { ...bridge, pendingCommands: bridge.pendingCommands.slice() };
  const wrongOwner = createRelicOracle(copy);
  try {
    for (let tick = 1; tick <= 80; tick += 1) {
      bridge.step(100);
      copy.pendingCommands = structuredClone(bridge.pendingCommands);
      for (const command of copy.pendingCommands) {
        if (command.type === 'monk.contextAtEntity' && command.data.intendedTaskKind === 'deposit') {
          expect(slot(bridge, monkCarriedRelicCodec).has(monk.id)).toBe(true);
          expect(command.data).toMatchObject({ unitId: monk.id, expectedOwner: monk.owner, targetEntityId: home.id });
          command.data.expectedOwner = 2;
        }
      }
      expect(slot(bridge, monkTasksCodec).get(monk.id)?.kind).not.toBe('deposit');
      oracle.observe(tick);
      if (slot(bridge, relicsInMonasteryCodec).get(home.id) === 1) {
        expect(() => wrongOwner.observe(tick)).toThrow('matching Monastery store increment');
        expect(oracle.deliveries).toMatchObject([{
          monk: monk.id, monastery: bridge.world.getEntityRef(home.id), tick, distanceAtPickup: 1, travel: 0,
        }]);
        expect(oracle.transported()).toEqual([]);
        return;
      }
      wrongOwner.observe(tick);
    }
    throw new Error('The nearby AI pickup was never stored');
  } finally {
    oracle.close();
    wrongOwner.close();
  }
});
