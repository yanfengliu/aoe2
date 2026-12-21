import { describe, expect, it } from 'vitest';

import { playerScoreCountersCodec, TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { worldStateOf } from './saveBlobTestUtils';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { getBuildingFootprint } from '../../src/game/content/buildingFootprints';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createSharedKindFixture } from '../../src/game/simulation/fixtures/economyBasics/sharedGathering';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { RALLY_GATHER_TARGETS } from '../../src/game/simulation/fixtures/economyBasics/rallyGatherEligibility';
import type { GathererComponent } from '../../src/game/simulation/types';

type Game = ReturnType<typeof createSimulationBridge>;

function until(game: Game, condition: () => boolean, limit = 450) {
  for (let t = 0; t < limit && !condition(); t++) game.step(100);
  expect(condition(), 'condition not reached by tick ' + game.world.tick).toBe(true);
}

function state(game: Game, id: number) {
  return game.world.getComponent<GathererComponent>(id, 'gatherer')!;
}

function alarm(kind: 'sheep' | 'tree' | 'berry-bush' = 'berry-bush') {
  const seed = 'shared-gathering-' + kind + '-fixture';
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const { units, resources, buildings } = game.getEconomyState();
  const worker = units.find(v => v.unitType === 'villager' && v.owner === 1)!.id;
  const tc = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
  const target = resources.find(r => r.x === 14 && r.y === 16)!;
  expect(game.selectEntityById(worker)).toBe(true);
  expect(game.issueContextCommandAtEntity(target.id)).toBe(true);
  until(game, () => state(game, worker).carriedAmount === 2);
  expect(game.selectEntityById(tc)).toBe(true);
  expect(game.issueAction('ring-town-bell')).toBe(true);
  game.step(100);
  return { game, seed, worker, tc, target };
}

function enter(game: Game, worker: number) {
  until(game, () => !game.world.getComponent(worker, 'position'));
}

describe('sheltering and resuming work', () => {
  it.each(['sheep', 'tree', 'berry-bush'] as const)('Back to Work returns to the same %s even with a different rally', kind => {
    const { game, worker, target } = alarm(kind);
    const resource = kind === 'tree' ? 'wood' : 'food';
    const stock = () => game.getHudState().playerResources[resource];
    const before = stock();
    expect(state(game, worker).carriedAmount).toBe(2);
    enter(game, worker);
    expect(stock()).toBe(before + 2);
    expect(state(game, worker)).toMatchObject({ carriedAmount: 0, carriedResource: null });
    expect(game.issueContextCommand(15, 10)).toBe(true);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(state(game, worker)).toMatchObject({ targetResourceId: target.id, carriedAmount: 0 });
    until(game, () => state(game, worker).carriedAmount > 0);
    expect(stock()).toBe(before + 2);
    expect(state(game, worker).targetResourceId).toBe(target.id);
  });

  it.each(['on the way', 'inside'])('keeps a sheltering job when saved %s', when => {
    const { game, seed, worker, tc, target } = alarm();
    const before = game.getHudState().playerResources.food;
    if (when === 'inside') enter(game, worker);
    const resumed = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    enter(resumed, worker);
    expect(state(resumed, worker).carriedAmount).toBe(0);
    expect(resumed.getHudState().playerResources.food).toBe(before + 2);
    expect(resumed.selectEntityById(tc)).toBe(true);
    expect(resumed.issueAction('back-to-work')).toBe(true);
    resumed.step(100);
    expect(state(resumed, worker).targetResourceId).toBe(target.id);
    until(resumed, () => state(resumed, worker).carriedAmount === 3);
    expect(resumed.getHudState().playerResources.food).toBe(before + 2);
  });

  it.each(['back-to-work', 'ring-town-bell'] as const)('cancels walks to shelter with %s before the last worker enters', action => {
    const { game, worker, target, tc } = alarm();
    expect(game.getSelectionState().actionOptions).toContain('back-to-work');
    const food = game.getHudState().playerResources.food;
    expect(game.issueAction(action)).toBe(true);
    game.step(100);
    expect(game.getHudState().playerResources.food).toBe(food);
    expect(state(game, worker).carriedAmount).toBe(2);
    expect(state(game, worker).targetResourceId).toBe(target.id);
    until(game, () => state(game, worker).carriedAmount > 2);
    expect(game.selectEntityById(tc)).toBe(true);
    expect(game.getSelectionState().actionOptions).not.toContain('back-to-work');
    expect(game.getSelectionState().actionOptions).not.toContain('ungarrison');
  });

  it('Ungarrison sends sheltered workers to the current gather point, including a different bush', () => {
    const { game, worker, target } = alarm();
    const before = game.getHudState().playerResources.food;
    enter(game, worker);
    expect(game.getHudState().playerResources.food).toBe(before + 2);
    const other = game.getEconomyState().resources.find(r => r.resourceType === 'berry-bush' && r.id !== target.id)!;
    expect(game.issueContextCommand(other.x, other.y)).toBe(true);
    expect(game.issueAction('ungarrison')).toBe(true);
    game.step(100);
    expect(state(game, worker)).toMatchObject({ targetResourceId: other.id, carriedAmount: 0 });
    until(game, () => state(game, worker).carriedAmount > 2);
    expect(game.getHudState().playerResources.food).toBe(before + 2);
    expect(state(game, worker).targetResourceId).toBe(other.id);
  });

  it('Ungarrison on open ground sends the crew there without starting the interrupted harvest', () => {
    const { game, worker } = alarm();
    enter(game, worker);
    expect(game.issueContextCommand(15, 10)).toBe(true);
    expect(game.issueAction('ungarrison')).toBe(true);
    game.step(100);
    expect(state(game, worker).targetResourceId).toBeNull();
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === worker)).toMatchObject({
      commandType: 'move', toX: 15, toY: 10,
    });
  });

  it.each([false, true])('resumes the construction chain, including a missing first site (%s)', remove => {
    const game = createSimulationBridge('single-villager-construction-fixture', { renderProjection: 'on-read' });
    const { buildings, units } = game.getEconomyState();
    const worker = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
    const tc = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
    game.selectEntityById(worker);
    expect(game.beginBuildingPlacement('house')).toBe(true);
    expect(game.confirmBuildingPlacement(12, 12, { queue: true })).toBe(true);
    expect(game.confirmBuildingPlacement(12, 15, { queue: true })).toBe(true);
    game.step(100);
    game.selectEntityById(tc);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    enter(game, worker);
    if (remove) {
      expect(game.selectEntityAtCell(12, 12)).toBe(true);
      expect(game.deleteSelectedEntity()).toBe(true);
      game.step(100);
      game.selectEntityById(tc);
    }
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === worker)).toMatchObject({ commandType: 'build' });
    until(game, () => game.getEconomyState().buildings.filter(b =>
      b.owner === 1 && b.buildingType === 'house' && b.isComplete,
    ).length === (remove ? 1 : 2), 1200);
  });

  it.each(['repair-fixture', 'unit-repair-fixture'])('returns to a damaged target in %s', seed => {
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const { buildings, units } = game.getEconomyState();
    const worker = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
    const tc = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
    const target = seed === 'repair-fixture'
      ? buildings.find(b => b.owner === 1 && b.buildingType === 'house')!.id
      : units.find(u => u.owner === 1 && u.unitType === 'battering-ram' && u.x === 14)!.id;
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(target)).toBe(true);
    game.step(100);
    expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
    enter(game, worker);
    const hp = game.getEntityHealth(target)!.currentHp;
    game.selectEntityById(tc);
    expect(game.issueAction('back-to-work')).toBe(true);
    until(game, () => game.getEntityHealth(target)!.currentHp > hp);
  });

  it.each(['ownFarm', 'enemyFarm', 'alliedFarm', 'tree', 'shoreFish', 'deepFish'] as const)(
    'Ungarrison uses ordinary gather eligibility on %s', key => {
      const game = createSimulationBridge('rally-gather-eligibility-fixture', { renderProjection: 'on-read' });
      const tc = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
      game.selectEntityById(tc);
      expect(game.queueTrainUnit('villager')).toBe(true);
      const trained = () => game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager');
      until(game, () => !!trained());
      const id = trained()!.id;
      expect(game.issueAction('ring-town-bell')).toBe(true);
      enter(game, id);
      const cell = RALLY_GATHER_TARGETS[key];
      const resource = game.getEconomyState().resources.find(n => n.x === cell.x && n.y === cell.y)!;
      expect(game.issueContextCommand(cell.x, cell.y)).toBe(true);
      expect(game.issueAction('ungarrison')).toBe(true);
      game.step(100);
      if (key === 'enemyFarm' || key === 'alliedFarm' || key === 'deepFish') {
        expect(state(game, id).targetResourceId).toBeNull();
        expect(game.getDebugSnapshot().unitPaths.find(p => p.id === id)).toMatchObject({ commandType: 'move' });
      } else {
        expect(state(game, id).targetResourceId).toBe(resource.id);
        until(game, () => state(game, id).carriedAmount > 0, 600);
      }
    },
  );

  it('puts previously idle villagers back where they stood on the second bell', () => {
    const game = createSimulationBridge('single-villager-construction-fixture', { renderProjection: 'on-read' });
    const { units, buildings } = game.getEconomyState();
    const idle = units.find(u => u.owner === 1 && u.unitType === 'villager')!;
    game.selectEntityById(buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    enter(game, idle.id);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    until(game, () => {
      const at = game.world.getComponent(idle.id, 'position');
      return at?.x === idle.x && at.y === idle.y && game.countIdleVillagers() === 1;
    });
  });

  it('does not advertise Back to Work for a lone archer or turn that archer into a gatherer', () => {
    const game = createSimulationBridge('castle-upgrades-fixture', { renderProjection: 'on-read' });
    const { units, buildings } = game.getEconomyState();
    const archer = units.find(u => u.owner === 1 && u.unitType === 'archer')!.id;
    const tc = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
    game.selectEntityById(archer);
    expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
    enter(game, archer);
    game.selectEntityById(tc);
    expect(game.getSelectionState().actionOptions).not.toContain('back-to-work');
    expect(game.issueContextCommand(14, 15)).toBe(true);
    expect(game.issueAction('ungarrison')).toBe(true);
    game.step(100);
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === archer)).toMatchObject({
      commandType: 'move', toX: 14, toY: 15,
    });
  });

  it.each(['back-to-work', 'ungarrison'] as const)('holds a first Shift move through shelter until %s', action => {
    const seed = 'single-villager-construction-fixture';
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const { units, buildings } = game.getEconomyState();
    const worker = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
    const town = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
    game.selectEntityById(worker);
    expect(game.issueMoveCommand(16, 12)).toBe(true);
    until(game, () => game.world.getComponent(worker, 'position')?.x === 16);
    expect(game.issueContextCommandAtEntity(town, { garrison: true })).toBe(true);
    expect(game.issueMoveCommand(19, 11, { queue: true })).toBe(true);
    game.step(100);
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === worker)?.commandType).toBe('garrison');
    const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    enter(b, worker);
    b.selectEntityById(town);
    expect(b.issueContextCommand(18, 14)).toBe(true);
    expect(b.issueAction(action)).toBe(true);
    for (let t = 0; t < 400; t++) b.step(100);
    expect(b.world.getComponent(worker, 'position')).toEqual(
      action === 'ungarrison' ? { x: 18, y: 14 } : { x: 19, y: 11 },
    );
  });

  it('a player order on the way to shelter replaces the suspended job', () => {
    const { game, worker, tc } = alarm();
    game.selectEntityById(worker);
    expect(game.issueMoveCommand(19, 11)).toBe(true);
    game.step(100);
    game.selectEntityById(tc);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === worker)).toMatchObject({
      commandType: 'move', toX: 19, toY: 11,
    });
    expect(state(game, worker).targetResourceId).toBeNull();
  });
  it('deposits the meat once even if the sheep decays while the worker is sheltered', () => {
    const { game, worker, target } = alarm('sheep');
    const food = game.getHudState().playerResources.food;
    enter(game, worker);
    expect(game.getHudState().playerResources.food).toBe(food + 2);
    until(game, () => !game.world.getComponent(target.id, 'resource'), 4_100);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(game.world.getComponent(worker, 'position')).toBeDefined();
    expect(game.getHudState().playerResources.food).toBe(food + 2);
    expect(state(game, worker)).toMatchObject({ carriedAmount: 0, targetResourceId: null });
  });

  it('finishes a full return trip before picking fruit again', () => {
    const { game, worker, tc, target } = alarm();
    expect(game.issueAction('back-to-work')).toBe(true);
    until(game, () => state(game, worker).task === 'to-dropoff');
    const food = game.getHudState().playerResources.food;
    const load = state(game, worker).carriedAmount;
    expect(load).toBeGreaterThan(2);
    expect(game.selectEntityById(tc)).toBe(true);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    enter(game, worker);
    expect(game.getHudState().playerResources.food).toBe(food + load);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(state(game, worker)).toMatchObject({ carriedAmount: 0, targetResourceId: target.id });
    expect(game.getHudState().playerResources.food).toBe(food + load);
    until(game, () => state(game, worker).carriedAmount > 0);
    expect(state(game, worker).targetResourceId).toBe(target.id);
  });
  it.each(['town-center', 'watch-tower'] as const)('admits a loaded worker beside a %s', buildingType => {
    const seed = 'shared-gathering-berry-bush-fixture';
    const scenario = createSharedKindFixture(seed);
    scenario.spawns.push(ownedSpawn(buildingType, 1, 25, 16, { vision: 8 }));
    scenario.spawns.push(ownedSpawn('villager', 1, 24, 16, { vision: 4 }));
    const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
    const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
    const worker = game.getEconomyState().units.find(u => u.x === 24 && u.y === 16)!.id;
    const building = game.getEconomyState().buildings.find(b => b.x === 25 && b.y === 16)!;
    Object.assign(state(game, worker), { carriedAmount: 6, carriedResource: 'gold' });
    const gold = game.getHudState().playerResources.gold;
    const paid = buildingType === 'town-center' ? 6 : 0;
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(building.id, { garrison: true })).toBe(true);
    game.step(100);
    expect(game.world.getComponent(worker, 'position')).toBeUndefined();
    expect(game.getHudState().playerResources.gold).toBe(gold + paid);
    expect(state(game, worker).carriedAmount).toBe(6 - paid);
    game.selectEntityById(building.id);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(game.world.getComponent(worker, 'position')).toBeDefined();
    expect(game.getHudState().playerResources.gold).toBe(gold + paid);
    expect(state(game, worker).carriedAmount).toBe(6 - paid);
  });

  it('credits only the Villagers who get in when the Town Center fills', () => {
    const seed = 'shared-gathering-berry-bush-fixture';
    const scenario = createSharedKindFixture(seed);
    scenario.spawns.push(ownedSpawn('town-center', 1, 25, 16, { vision: 8 }));
    for (let n = 0; n < 4; n++) {
      for (const [x, y] of [[24, 16 + n], [29, 16 + n], [25 + n, 15], [25 + n, 20]] as const) {
        scenario.spawns.push(ownedSpawn('villager', 1, x, y, { vision: 4 }));
      }
    }
    const map = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(seed, map, undefined, 'live', { scenario }).saveGame();
    const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
    const { buildings, units } = game.getEconomyState();
    const home = buildings.find(b => b.x === 25 && b.y === 16)!;
    const crew = units.filter(u => u.owner === 1 && u.x >= 24 && u.unitType === 'villager');
    expect(crew).toHaveLength(16);
    for (const u of crew) Object.assign(state(game, u.id), { carriedAmount: 3, carriedResource: 'stone' });
    const stone = game.getHudState().playerResources.stone;
    expect(game.selectUnitsByIds(crew.map(u => u.id))).toBe(true);
    expect(game.issueContextCommandAtEntity(home.id, { garrison: true })).toBe(true);
    for (let t = 0; t < 25; t++) game.step(100);
    const outside = crew.filter(u => game.world.getComponent(u.id, 'position'));
    expect(outside).toHaveLength(1);
    expect(state(game, outside[0]!.id)).toMatchObject({ carriedAmount: 3, carriedResource: 'stone' });
    expect(game.getHudState().playerResources.stone).toBe(stone + 45);
    const scores = game.world.getState(playerScoreCountersCodec.slot);
    expect(playerScoreCountersCodec.deserialize(scores as Parameters<typeof playerScoreCountersCodec.deserialize>[0])
      .get(1)?.resourcesGathered).toBe(45);
  });

  it('retains the load in shelter when replaying a historical bell', () => {
    const { game, worker, seed } = alarm();
    const save = game.saveGame();
    delete worldStateOf(save)[TIER_3_SLOTS.pendingHumanCommands];
    const world = createReplayWorldOnly(save.worldSnapshot, { seed });
    for (let i = 0; i < 260; i++) world.step();
    expect(world.getComponent(worker, 'position')).toBeUndefined();
    expect(world.getComponent(worker, 'gatherer')).toMatchObject({ carriedAmount: 2, carriedResource: 'food' });
  });

  it('passes a nearer sealed tower and finds the open Town Center', () => {
    const seed = 'shared-gathering-berry-bush-fixture';
    const scenario = createSharedKindFixture(seed);
    const { width, height } = getBuildingFootprint('watch-tower');
    scenario.spawns.push(ownedSpawn('watch-tower', 1, 17, 12, { vision: 8 }));
    for (let x = 16; x <= 17 + width; x++) {
      for (let y = 11; y <= 12 + height; y++) {
        if (x > 16 && x < 17 + width && y > 11 && y < 12 + height) continue;
        scenario.spawns.push({ kind: 'tree', x, y, baseOwner: null, owner: null, amount: 100 });
      }
    }
    const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
    const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
    const tc = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    game.selectEntityById(tc.id);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    until(game, () => game.getSelectionState().inventory === '8 / 15 garrisoned');
  });
});
