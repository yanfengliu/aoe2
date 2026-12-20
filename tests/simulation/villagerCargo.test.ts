import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';

function loaded(food: 'sheep' | 'berry-bush' = 'sheep') {
  const seed = food === 'sheep' ? 'aoe2-prototype' : 'shared-gathering-berry-bush-fixture';
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const { units, resources, buildings } = game.getEconomyState();
  const id = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
  const tc = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
  const worker = () => game.world.getComponent<GathererComponent>(id, 'gatherer')!;
  const bank = () => game.getHudState().playerResources;
  const until = (done: () => boolean, limit = 450) => {
    for (let t = 0; t < limit && !done(); t++) game.step(100);
    expect(done(), 'condition not reached by tick ' + game.world.tick).toBe(true);
  };
  game.selectEntityById(id);
  expect(game.issueContextCommandAtEntity(resources.find(r => r.resourceType === food)!.id)).toBe(true);
  until(() => worker().carriedAmount === 3);
  expect(worker().carriedResource).toBe('food');
  return { game, id, tc, worker, bank, until, resources };
}

describe('the contents of a villager’s load', () => {
  it.each(['gold', 'stone'] as const)('does not turn three food into %s by retasking', metal => {
    const { game, worker, bank, until, resources } = loaded();
    const mine = resources.find(r => r.resourceType === metal + '-mine')!;
    const stock = bank();
    const ore = () => game.world.getComponent(mine.id, 'resource')!.amount;
    const before = ore();
    expect(game.issueContextCommandAtEntity(mine.id)).toBe(true);
    game.step(100);
    expect(worker()).toMatchObject({ task: 'to-resource', carriedResource: 'food', carriedAmount: 3 });
    until(() => ore() < before);
    expect(worker().carriedResource).toBe(metal);
    expect(worker().carriedAmount).toBe(before - ore());
    until(() => bank()[metal] > stock[metal], 800);
    expect(bank()[metal] - stock[metal]).toBe(before - ore());
    expect(bank().food).toBe(stock.food);
  });

  it('keeps food across different food sources, including a cancelled walk to gold', () => {
    const { game, until, worker, resources } = loaded();
    expect(game.issueContextCommandAtEntity(resources.find(r => r.resourceType === 'gold-mine')!.id)).toBe(true);
    game.step(100);
    expect(game.issueContextCommandAtEntity(resources.find(r => r.resourceType === 'berry-bush')!.id)).toBe(true);
    until(() => worker().carriedAmount !== 3);
    expect(worker()).toMatchObject({ carriedResource: 'food', carriedAmount: 4 });
  });

  it('pays only the builders who reached the Mill when work finishes', () => {
    const game = createSimulationBridge('shared-gathering-berry-bush-fixture', { renderProjection: 'on-read' });
    const { units, resources } = game.getEconomyState();
    const [one, two] = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
    if (!one || !two) throw Error('The Mill needs two builders');
    const worker = (id: number) => game.world.getComponent<GathererComponent>(id, 'gatherer')!;
    const food = () => game.getHudState().playerResources.food;
    const bank = food();
    game.selectEntityById(one);
    expect(game.issueContextCommandAtEntity(resources.find(r => r.x === 14 && r.y === 16)!.id)).toBe(true);
    for (let i = 0; i < 300 && worker(one).carriedAmount < 3; i++) game.step(100);
    expect(worker(one).carriedAmount).toBe(3);
    expect(game.issueMoveCommand(15, 17)).toBe(true);
    game.selectEntityById(two);
    expect(game.beginBuildingPlacement('mill')).toBe(true);
    expect(game.confirmBuildingPlacement(28, 16)).toBe(true);
    const site = () => game.getEconomyState().buildings.find(b => b.buildingType === 'mill')!;
    game.step(100);
    for (let tick = 0; tick < 800 && site().buildProgressTicks < site().totalBuildTicks - 4; tick++) game.step(100);
    expect(site().isComplete).toBe(false);
    game.selectEntityById(one);
    expect(game.issueContextCommandAtEntity(site().id)).toBe(true);
    for (let tick = 0; tick < 8; tick++) game.step(100);
    expect(site().isComplete).toBe(true);
    expect(worker(one).carriedAmount).toBe(3);
    expect(food()).toBe(bank);
  });

  it('credits a builder at the Mill even with another building queued', () => {
    const { game, worker, until, bank } = loaded('berry-bush');
    const food = bank().food;
    expect(game.beginBuildingPlacement('mill')).toBe(true);
    expect(game.confirmBuildingPlacement(16, 16, { queue: true })).toBe(true);
    expect(game.confirmBuildingPlacement(16, 12, { queue: true })).toBe(true);
    const done = () => game.getEconomyState().buildings.filter(b => b.buildingType === 'mill' && b.isComplete).length;
    until(() => done() === 1, 800);
    expect(worker().carriedAmount).toBe(0);
    expect(bank().food).toBe(food + 3);
    until(() => done() === 2, 800);
    expect(bank().food).toBe(food + 3);
  });

  it.each(['farm', 'mill', 'mining-camp', 'lumber-camp', 'house'] as const)(
    'handles an existing food load exactly once when completing a %s', type => {
      const { game, until, bank, worker } = loaded();
      const prior = bank().food;
      expect(game.beginBuildingPlacement(type)).toBe(true);
      expect(game.confirmBuildingPlacement(12, 12)).toBe(true);
      const complete = () => game.getEconomyState().buildings.some(b =>
        b.owner === 1 && b.x === 12 && b.y === 12 && b.isComplete,
      );
      game.step(100);
      expect(worker()).toMatchObject({ carriedAmount: 3, carriedResource: 'food' });
      expect(bank().food).toBe(prior);
      until(complete, 800);
      const credited = type === 'house' ? 0 : 3;
      expect(bank().food).toBe(prior + credited);
      expect(worker().carriedAmount).toBe(3 - credited);
      game.step(100);
      expect(bank().food).toBe(prior + credited);
    },
  );
});
