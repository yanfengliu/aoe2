import { describe, expect, it } from 'vitest';
import { needsMoreCastleFarms } from '../../src/game/simulation/aiEconomyPlan';

describe('food after the Castle Age building plan', () => {
  const village = {
    villagers: 40, farmsPlaced: 8, idleFarms: 0, naturalFoodGatherers: 0, hasWoodDropSite: true,
  };

  it('turns surplus wood into work beyond the opening eight farms', () => {
    expect(needsMoreCastleFarms(village, 460, 60)).toBe(true);
    expect(needsMoreCastleFarms({ ...village, farmsPlaced: 12 }, 460, 60)).toBe(true);
    expect(needsMoreCastleFarms({ ...village, farmsPlaced: 13 }, 1800, 60)).toBe(false);
  });

  it('counts the crew already feeding the town and the fields still awaiting a farmer', () => {
    expect(needsMoreCastleFarms({ ...village, naturalFoodGatherers: 5 }, 1500, 60)).toBe(false);
    expect(needsMoreCastleFarms({ ...village, idleFarms: 3 }, 1500, 60)).toBe(false);
    expect(needsMoreCastleFarms({ ...village, hasWoodDropSite: false }, 1500, 60)).toBe(false);
  });

  it('keeps the working wood reserve after the actual farm price', () => {
    expect(needsMoreCastleFarms(village, 459, 60)).toBe(false);
    expect(needsMoreCastleFarms(village, 459, 40)).toBe(true);
  });
});
