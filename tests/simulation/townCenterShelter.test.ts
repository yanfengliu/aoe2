// structures.csv's Town Center row says "15 units (supports 5 population)" and
// "max 10 arrows". The game held 5 and fired at most 5 — so a base under raid
// could shelter a quarter of its villagers, and a full Town Center shot at half
// strength. Both are the data's numbers, and both matter: sheltering villagers
// from a raid is the whole reason a Town Center takes people in.

import { describe, it, expect } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';

import {
  buildingArrowCount,
  buildingGarrisonCapacity,
  canGarrisonAt,
} from '../../src/game/simulation/prototypeBuildingRules';

describe('Town Center shelter', () => {
  it('holds fifteen, the number the data gives it', () => {
    expect(buildingGarrisonCapacity('town-center')).toBe(15);
    expect(canGarrisonAt('town-center', 'villager')).toBe(true);
  });

  it('fires only for sheltered villagers, to a ceiling of ten', () => {
    expect(buildingArrowCount('town-center', 0, 0)).toBe(0);
    expect(buildingArrowCount('town-center', 3, 3)).toBe(0);
    expect(buildingArrowCount('town-center', 4, 1, 2)).toBe(2);
    expect(buildingArrowCount('town-center', 15, 0, 15)).toBe(10);
  });

  it('stays silent until entry and stops launching when the last villager leaves', () => {
    const bridge = createSimulationBridge('town-center-defense-fixture');
    expect(bridge.selectEntityAtCell(8, 8)).toBe(true);
    expect(bridge.getSelectionState().attack).toBeNull();
    expect(bridge.getSelectionState().activity?.verb).toBe('idle');
    expect(bridge.issueAction('ring-town-bell')).toBe(true);
    for (let tick = 0; tick < 80; tick++) {
      bridge.step(100);
      if (bridge.getSelectionState().inventory?.startsWith('1 /')) break;
      expect(bridge.getInFlightProjectiles()).toHaveLength(0);
    }
    expect(bridge.getSelectionState().attack).toBe(5);
    const shots = bridge.getInFlightProjectiles();
    expect(shots).toHaveLength(1);
    const last = shots[0]!.id;
    const firing = { verb: 'attacking', target: null };
    expect.soft(bridge.getSelectionState().activity).toEqual(firing);
    const savedGame = bridge.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame });
    expect(resumed.selectEntityAtCell(8, 8)).toBe(true);
    expect.soft(resumed.getSelectionState().activity).toEqual(firing);
    expect(resumed.queueTrainUnit('villager')).toBe(true);
    resumed.step(100);
    expect(resumed.getSelectionState().activity).toEqual({ verb: 'training', target: { kind: 'unit', type: 'villager' } });
    expect(bridge.issueAction('ungarrison')).toBe(true);
    for (let tick = 0; tick < 50; tick++) {
      bridge.step(100);
      expect(bridge.getSelectionState().activity?.verb).toBe('idle');
      expect(bridge.getSelectionState().attack).toBeNull();
      expect(bridge.getInFlightProjectiles().every(shot => shot.id === last)).toBe(true);
    }
  });
});
