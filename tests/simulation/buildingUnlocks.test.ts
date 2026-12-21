// The same completed building unlocks the command and admits placement.
// Work from an empty base so a second building cannot mask a dependency.
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { AgeType, BuildableBuildingType } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

const seed = 'castle-town-center-fixture';
const opts = { renderProjection: 'on-read' } as const;
type Game = ReturnType<typeof createSimulationBridge>;

function open(age: AgeType, civ = 'Britons') {
  const save = createSimulationBridge(seed, opts).saveGame();
  const state = worldStateOf(save);
  state['aoe2.playerAges'] = [[1, age], [2, 'dark-age']];
  state['aoe2.playerCivilizations'] = [[1, civ], [2, 'Franks']];
  (state['aoe2.playerResources'] as unknown[][])[0]![1] = { food: 2400, wood: 2400, gold: 2400, stone: 1600 };
  return createSimulationBridge(seed, { ...opts, savedGame: save });
}

function menu(game: Game) {
  const worker = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  expect(game.selectEntityById(worker.id)).toBe(true);
  return game.getSelectionState().buildOptions;
}

function ticks(game: Game, n: number) {
  for (let i = 0; i < n; i++) game.step(100);
}

function build(game: Game, type: BuildableBuildingType, x = 14, y = 8) {
  menu(game);
  expect(game.beginBuildingPlacement(type)).toBe(true);
  expect(game.confirmBuildingPlacement(x, y)).toBe(true);
  ticks(game, 1);
  return game.getEconomyState().buildings.find(b => b.x === x && b.y === y)!;
}

it.each(['feudal-age', 'castle-age', 'imperial-age'] as const)('opens the smith and defences in %s without a Barracks', age => {
  const game = open(age);
  for (const type of ['blacksmith', 'watch-tower', 'stone-wall', 'stone-gate'] as const) {
    expect(menu(game)).toContain(type);
    expect(game.beginBuildingPlacement(type)).toBe(true);
  }
  expect(menu(game)).not.toContain('archery-range');
  expect(menu(game)).not.toContain('stable');
  expect(build(game, 'watch-tower').buildingType).toBe('watch-tower');
});

it.each([
  ['barracks', 'archery-range'], ['barracks', 'stable'],
  ['mill', 'market'], ['blacksmith', 'siege-workshop'],
] as const)('the first finished %s unlocks %s even after loss and a save', (requirement, next) => {
  const game = open('castle-age');
  expect(menu(game)).not.toContain(next);
  expect(game.beginBuildingPlacement(next)).toBe(false);
  const first = build(game, requirement);
  expect(first.isComplete).toBe(false);
  expect(menu(game)).not.toContain(next);
  ticks(game, 1000);
  expect(menu(game)).toContain(next);
  game.selectEntityById(first.id);
  expect(game.deleteSelectedEntity()).toBe(true);
  ticks(game, 1);
  expect(game.getEconomyState().buildings.some(b => b.id === first.id)).toBe(false);
  const copy = createSimulationBridge(seed, { ...opts, savedGame: game.saveGame() });
  expect(menu(copy)).toContain(next);
  expect(build(copy, next).buildingType).toBe(next);
});

it('an abandoned foundation never grants a Market and a Barracks never replaces a Mill', () => {
  const game = open('feudal-age');
  const mill = build(game, 'mill');
  game.selectEntityById(mill.id);
  game.deleteSelectedEntity();
  ticks(game, 1);
  build(game, 'barracks', 13, 13);
  ticks(game, 900);
  expect(menu(game)).toContain('stable');
  expect(menu(game)).not.toContain('market');
});

it('keeps age gates, the Khmer exemption and the Goth walls restriction separate', () => {
  const dark = menu(open('dark-age', 'Khmer'));
  for (const gated of ['watch-tower', 'blacksmith', 'market', 'stable', 'stone-wall', 'stone-gate', 'siege-workshop']) {
    expect(dark).not.toContain(gated);
  }
  const feudal = menu(open('feudal-age', 'Khmer'));
  expect(feudal).toEqual(expect.arrayContaining(['market', 'stable', 'archery-range']));
  expect(feudal).not.toContain('siege-workshop');
  expect(menu(open('castle-age', 'Khmer'))).toContain('siege-workshop');
  const goth = menu(open('feudal-age', 'Goths'));
  expect(goth).not.toContain('stone-wall');
  expect(goth).not.toContain('stone-gate');
  expect(goth).toContain('watch-tower');
});
