// Construction and advancement tests begin with one Town Center and a builder.
// Change only the age, civilization and budget. Every tested building is placed
// and worked by its builder through the game commands.
import { expect } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { AgeType, BuildableBuildingType } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

export const seed = 'castle-town-center-fixture';
export const opts = { renderProjection: 'on-read' } as const;
export type Game = ReturnType<typeof createSimulationBridge>;

export function emptyBase(age: AgeType, civ = 'Britons') {
  const save = createSimulationBridge(seed, opts).saveGame();
  const state = worldStateOf(save);
  state['aoe2.playerAges'] = [[1, age], [2, 'dark-age']];
  state['aoe2.playerCivilizations'] = [[1, civ], [2, 'Franks']];
  (state['aoe2.playerResources'] as unknown[][])[0]![1] = { food: 2400, wood: 2400, gold: 2400, stone: 1600 };
  return createSimulationBridge(seed, { ...opts, savedGame: save });
}

export function menu(game: Game) {
  const worker = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  expect(game.selectEntityById(worker.id)).toBe(true);
  return game.getSelectionState().buildOptions;
}

export function ticks(game: Game, n: number) {
  for (let i = 0; i < n; i++) game.step(100);
}

export function build(game: Game, type: BuildableBuildingType, x = 14, y = 8, delay = 1) {
  menu(game);
  expect(game.beginBuildingPlacement(type)).toBe(true);
  expect(game.confirmBuildingPlacement(x, y)).toBe(true);
  ticks(game, delay);
  return game.getEconomyState().buildings.find(b => b.x === x && b.y === y)!;
}
