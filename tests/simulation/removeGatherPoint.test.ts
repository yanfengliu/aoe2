// These orders share the same tick when the game is paused. The flag and
// the next recruit must see the same last command after a save.
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';

const seed = 'aoe2-prototype';

it.each([false, true])('removing the flag also clears a pending point (set another %s)', replace => {
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const town = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
  expect(game.selectEntityById(town.id)).toBe(true);
  expect(game.issueContextCommand(14, 11)).toBe(true);
  game.step(100);
  game.setPaused(true);
  expect(game.issueContextCommand(13, 11)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toMatchObject({ x: 13, y: 11 });
  expect(game.issueAction('remove-gather-point')).toBe(true);
  expect(game.getSelectionState().rallyPoint).toBeNull();
  if (replace) expect(game.issueContextCommand(15, 10)).toBe(true);
  const point = replace ? { x: 15, y: 10 } : null;
  expect(game.getSelectionState().rallyPoint).toEqual(point);
  const resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
  resumed.setPaused(false);
  resumed.step(100);
  expect(resumed.selectEntityById(town.id)).toBe(true);
  expect(resumed.getSelectionState().rallyPoint).toEqual(point);
});

it('refuses to remove a gather point with a worker selected', () => {
  const game = createSimulationBridge('selection-controls-fixture', { renderProjection: 'on-read' });
  const worker = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  expect(game.selectEntityById(worker.id)).toBe(true);
  expect(game.issueAction('remove-gather-point')).toBe(false);
});
