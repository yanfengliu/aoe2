// The flag belongs to the production site from the moment the foundation
// is confirmed. Setting it must not start training before construction ends.
import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';

const seed = 'castle-town-center-fixture';
const options = { renderProjection: 'on-read' } as const;
type Game = ReturnType<typeof createSimulationBridge>;

function ticks(game: Game, n: number) {
  for (let i = 0; i < n; i++) game.step(100);
}
function place(type: 'town-center' | 'barracks' | 'house' | 'market') {
  const game = createSimulationBridge(type === 'market' ? 'feudal-market-fixture' : seed, options);
  const builder = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  game.selectEntityById(builder.id);
  expect(game.beginBuildingPlacement(type)).toBe(true);
  expect(game.confirmBuildingPlacement(14, type === 'market' ? 13 : 8)).toBe(true);
  ticks(game, 1);
  const site = game.getEconomyState().buildings.find(b => b.x === 14)!;
  expect(site).toMatchObject({ isComplete: false, buildProgressTicks: 0 });
  expect(game.selectEntityById(site.id)).toBe(true);
  return { game, site, builder };
}

it.each(['town-center', 'barracks', 'market'] as const)('only offers working controls on a %s foundation', type => {
  const { game } = place(type);
  expect(game.getSelectionState()).toMatchObject({
    trainOptions: [], researchOptions: [], visibleResearchOptions: [],
    marketOptions: [], actionOptions: [], commandCosts: [], unavailableCommands: [],
  });
  ticks(game, 2100);
  expect(game.getSelectionState().trainOptions.length).toBeGreaterThan(0);
});

it('remembers an early Town Center flag through a save and sends the first recruit to it', () => {
  const { game, site, builder } = place('town-center');
  const other = game.getEconomyState().buildings.find(b => b.owner === 1 && b.id !== site.id)!;
  expect(game.getSelectionState().rallyPoint).toBeNull();
  expect(game.queueTrainUnit('villager')).toBe(false);
  expect(game.issueAction('ring-town-bell')).toBe(false);
  expect(game.issueContextCommand(18, 12)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toEqual({ x: 18, y: 12 });
  game.selectEntityById(other.id);
  expect(game.getSelectionState().rallyPoint).toBeNull();
  const copy = createSimulationBridge(seed, { ...options, savedGame: game.saveGame() });
  ticks(copy, 2100);
  expect(copy.selectEntityById(site.id)).toBe(true);
  expect(copy.getSelectionState().rallyPoint).toEqual({ x: 18, y: 12 });
  expect(copy.queueTrainUnit('villager')).toBe(true);
  ticks(copy, 380);
  const next = copy.getEconomyState().units.find(u => u.owner === 1 && u.id !== builder.id);
  expect(next).toMatchObject({ unitType: 'villager', x: 18, y: 12 });
});

it('sets and clears a Barracks flag on a visible entity before training is possible', () => {
  const { game, site, builder } = place('barracks');
  expect(game.issueContextCommandAtEntity(builder.id)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toEqual({ x: builder.x, y: builder.y });
  ticks(game, 20);
  expect(game.queueTrainUnit('militia')).toBe(false);
  expect(game.issueAction('remove-gather-point')).toBe(true);
  expect(game.getSelectionState().rallyPoint).toBeNull();
  expect(game.issueContextCommandAtEntity(site.id)).toBe(true);
  expect(game.getSelectionState().rallyPoint).toMatchObject({ inside: true });
  ticks(game, 800);
  expect(game.queueTrainUnit('militia')).toBe(true);
  ticks(game, 250);
  expect(game.getSelectionState().inventory).toMatch(/^1 \/ /);
});

it.each([0, 600])('leaves houses without production controls at tick %i', elapsed => {
  const { game, site } = place('house');
  ticks(game, elapsed);
  expect(game.getEconomyState().buildings.find(b => b.id === site.id)?.isComplete).toBe(elapsed > 0);
  expect(game.getSelectionState().rallyPoint).toBeUndefined();
  expect(game.issueContextCommand(18, 12)).toBe(false);
  expect(game.issueContextCommandAtEntity(site.id)).toBe(false);
  expect(game.issueAction('remove-gather-point')).toBe(false);
});
