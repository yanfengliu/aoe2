import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';

type Game = ReturnType<typeof createSimulationBridge>;

function until(game: Game, condition: () => boolean, limit = 900) {
  for (let t = 0; t < limit && !condition(); t++) game.step(100);
  expect(condition(), 'condition not reached by tick ' + game.world.tick).toBe(true);
}

function state(game: Game, id: number) {
  return game.world.getComponent<GathererComponent>(id, 'gatherer')!;
}

function crew(kind = 'berry-bush') {
  const seed = 'shared-gathering-' + kind + '-fixture';
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const { units, resources } = game.getEconomyState();
  const ids = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  const target = resources.find(r => r.x === 14 && r.y === 16)!;
  const id = ids[0]!;
  game.selectEntityById(id);
  expect(game.issueContextCommandAtEntity(target.id)).toBe(true);
  until(game, () => state(game, id).carriedAmount === 2);
  return { game, id, ids, target, seed };
}

describe('Drop Off Resources', () => {
  it.each(['berry-bush', 'sheep', 'tree', 'gold-mine', 'stone-mine'])(
    'banks a partial load and returns to the same %s after a save before the next tick', kind => {
      const { game, seed, id, target } = crew(kind);
      const resource = state(game, id).carriedResource!;
      const before = game.getHudState().playerResources[resource];
      expect(game.issueDropOffResources()).toBe(true);
      const resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
      resumed.step(100);
      expect(state(resumed, id).task).toBe('to-dropoff');
      until(resumed, () => resumed.getHudState().playerResources[resource] > before);
      expect(resumed.getHudState().playerResources[resource]).toBe(before + 2);
      until(resumed, () => state(resumed, id).carriedAmount > 0);
      expect(state(resumed, id)).toMatchObject({ targetResourceId: target.id, carriedResource: resource });
    },
  );

  it('leaves an empty-handed teammate on the original walk', () => {
    const { game, ids, id } = crew();
    const other = ids[1]!;
    game.selectEntityById(other);
    expect(game.issueMoveCommand(24, 13)).toBe(true);
    game.step(100);
    expect(game.issueDropOffResources()).toBe(false);
    game.selectUnitsByIds([id, other]);
    expect(game.issueDropOffResources()).toBe(true);
    game.step(100);
    expect(state(game, id).task).toBe('to-dropoff');
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === other)).toMatchObject({
      commandType: 'move', toX: 24, toY: 13,
    });
  });

  it('a move cancels the trip without crediting the load or resuming the harvest', () => {
    const { game, id } = crew();
    const before = game.getHudState().playerResources.food;
    expect(game.issueDropOffResources()).toBe(true);
    game.step(100);
    expect(game.issueMoveCommand(22, 15)).toBe(true);
    for (let tick = 0; tick < 200; tick++) game.step(100);
    expect(game.getHudState().playerResources.food).toBe(before);
    expect(state(game, id)).toMatchObject({ carriedAmount: 2, targetResourceId: null });
  });

  it('returns to construction after delivering', () => {
    const { game, id } = crew();
    expect(game.beginBuildingPlacement('house')).toBe(true);
    expect(game.confirmBuildingPlacement(19, 14)).toBe(true);
    game.step(100);
    game.selectEntityById(id);
    const before = game.getHudState().playerResources.food;
    expect(game.issueDropOffResources()).toBe(true);
    until(game, () => game.getHudState().playerResources.food === before + 2);
    until(game, () => game.getEconomyState().buildings.some(b => b.buildingType === 'house' && b.isComplete));
  });

  it.each(['build', 'deliver'] as const)('an alarm settles a delivery and resumes the pending %s job', task => {
    const { game, id, seed } = crew();
    const before = game.getHudState().playerResources.food;
    const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!;
    if (task === 'build') {
      expect(game.beginBuildingPlacement('house')).toBe(true);
      expect(game.confirmBuildingPlacement(19, 14)).toBe(true);
      game.step(100);
      game.selectEntityById(id);
      expect(game.issueDropOffResources()).toBe(true);
    } else {
      expect(game.issueContextCommandAtEntity(tc.id)).toBe(true);
    }
    game.step(100);
    expect(state(game, id).task).toBe('to-dropoff');
    if (task === 'build') expect(state(game, id).afterDelivery?.kind).toBe('build');
    const next = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 19)!;
    expect(game.issueContextCommandAtEntity(next.id, { queue: true })).toBe(true);
    game.selectEntityById(tc.id);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    until(game, () => !game.world.getComponent(id, 'position'));
    for (let i = 0; i < 15; i++) game.step(100);
    expect(state(game, id)).toMatchObject({ task: 'idle', carriedAmount: 0, targetResourceId: null });
    expect(game.getHudState().playerResources.food).toBe(before + 2);
    const back = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    back.selectEntityById(tc.id);
    expect(back.issueAction('back-to-work')).toBe(true);
    back.step(100);
    if (task === 'build') {
      expect(back.getDebugSnapshot().unitPaths.find(p => p.id === id)?.commandType).toBe('build');
      until(back, () => back.getEconomyState().buildings.some(b => b.buildingType === 'house' && b.isComplete));
    }
    until(back, () => state(back, id).carriedAmount > 0);
    expect(state(back, id).targetResourceId).toBe(next.id);
    expect(back.getHudState().playerResources.food).toBe(before + 2);
  });

  it.each([true, false])('G replaces suspended work and queued orders (outside flag: %s)', flag => {
    const { game, id } = crew();
    const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!;
    const next = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 19)!;
    expect(game.issueContextCommandAtEntity(next.id, { queue: true })).toBe(true);
    game.step(100);
    game.selectEntityById(tc.id);
    if (flag) expect(game.issueContextCommand(16, 12)).toBe(true);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    until(game, () => !game.world.getComponent(id, 'position'));
    expect(game.issueAction('ungarrison')).toBe(true);
    for (let i = 0; i < 340; i++) game.step(100);
    expect(state(game, id)).toMatchObject({ task: 'idle', carriedAmount: 0, targetResourceId: null });
    expect(game.getEconomyState().resources.find(r => r.id === next.id)?.amount).toBe(next.amount);
    expect(game.world.getComponent(id, 'position')).toBeDefined();
    if (flag) expect(game.world.getComponent(id, 'position')).toEqual({ x: 16, y: 12 });
  });

  it('a fishing ship lands its current catch and fishes again', () => {
    const game = createSimulationBridge('naval-fixture', { renderProjection: 'on-read' });
    const dock = game.getEconomyState().buildings.find(b => b.buildingType === 'dock' && b.owner === 1)!;
    game.selectEntityById(dock.id);
    expect(game.queueTrainUnit('fishing-ship')).toBe(true);
    const boat = () => game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'fishing-ship');
    until(game, () => !!boat());
    const id = boat()!.id;
    const fish = game.getEconomyState().resources.find(r => r.resourceType === 'fish')!;
    game.selectEntityById(id);
    expect(game.issueContextCommand(fish.x, fish.y)).toBe(true);
    until(game, () => state(game, id).carriedAmount === 2, 1_800);
    const before = game.getHudState().playerResources.food;
    expect(game.issueDropOffResources()).toBe(true);
    until(game, () => game.getHudState().playerResources.food > before);
    expect(game.getHudState().playerResources.food).toBe(before + 2);
    until(game, () => state(game, id).carriedAmount > 0);
    expect(state(game, id).carriedResource).toBe('food');
  });
});
