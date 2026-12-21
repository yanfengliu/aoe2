// A second copy of one building cannot replace the other qualifying type.
// The visible lock, placement flow and age admission must agree.
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { build, emptyBase, opts, seed, ticks, type Game } from './emptyBase';

function town(game: Game) {
  const tc = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
  expect(game.selectEntityById(tc.id)).toBe(true);
  return game.getSelectionState();
}

it.each([
  ['dark-age', 'feudal-age', 'mill', 'barracks'],
  ['feudal-age', 'castle-age', 'blacksmith', 'market'],
  ['castle-age', 'imperial-age', 'monastery', 'university'],
] as const)('advancing from %s to %s requires two different types', (age, next, first, other) => {
  const game = emptyBase(age);
  if (other === 'market') expect(build(game, 'mill', 8, 14, 1300).isComplete).toBe(true);
  expect(build(game, first, 14, 8, 1300).isComplete).toBe(true);
  expect(build(game, first, 14, 13, 1300).isComplete).toBe(true);
  const panel = town(game);
  expect(panel.visibleResearchOptions).toContain(next);
  expect(panel.researchOptions).not.toContain(next);
  expect(panel.unavailableCommands.find(c => c.kind === 'research' && c.id === next)?.reason).toMatch(/different.*have 1/i);
  expect(game.queueResearch(next)).toBe(false);
  expect(build(game, other, 4, 13, 1).isComplete).toBe(false);
  expect(town(game).researchOptions).not.toContain(next);
  ticks(game, 1500);
  const copy = createSimulationBridge(seed, { ...opts, savedGame: game.saveGame() });
  expect(town(copy).researchOptions).toContain(next);
  expect(copy.queueResearch(next)).toBe(true);
});

it('Khmer need no prerequisite buildings and can advance one age at a time', () => {
  const game = emptyBase('dark-age', 'Khmer');
  const menu = town(game);
  expect(menu.researchOptions).toContain('feudal-age');
  expect(menu.researchOptions).not.toContain('castle-age');
  expect(game.queueResearch('feudal-age')).toBe(true);
});
