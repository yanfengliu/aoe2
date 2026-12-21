import { expect, it } from 'vitest';
import { queuedEntityOrdersCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { codecSlotValue } from './saveBlobTestUtils';

import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import {
  gathererOf, placeCampWithVillagers, stepUntil, villagerIdsOf,
} from './postConstructionAutoGatherTestKit';

function finishMill(setup: 'open' | 'tree' | 'ford' | 'depleted' | 'shelter' | 'bell' | 'hidden' | 'last' | 'door' = 'open', atCompletion = false, farTower = false) {
  const seed = 'naval-fixture';
  const scene = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(scene.width, scene.height);
  const terrain = createGrassFixtureTerrain();
  const depleted = setup === 'depleted';
  const shelter = setup === 'shelter' || setup === 'bell';
  const ford = shelter || setup === 'ford';
  if (ford) {
    for (let y = 0; y < scene.height; y++) {
      if (y !== 15 && y !== 8) setTerrainKind(terrain, 18, y, 'water');
    }
  }
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scene, terrain,
    spawns: [
      ownedSpawn('town-center', 1, setup === 'door' ? 11 : shelter ? 22 : 5, setup === 'door' ? 15 : shelter ? 19 : 8, { vision: 10 }),
      ...(setup === 'tree' ? [gaiaSpawn('tree', 15, 15, { amount: 100 })] : []),
      ownedSpawn('villager', 1, 15, 16, { vision: setup === 'hidden' ? 7 : 9 }),
      ...(setup === 'bell' || farTower ? [ownedSpawn('watch-tower', 1, 1, 16, { vision: 4 })] : []),
      ownedSpawn('watch-tower', 2, 18, 8, { vision: 12 }),
      gaiaSpawn('berry-bush', depleted ? 19 : 22, 16, { amount: setup === 'last' ? 10 : 100 }),
      ...(depleted ? [gaiaSpawn('berry-bush', 15, 17, { amount: 1 })] : []),
      ...(ford ? [gaiaSpawn('berry-bush', 10, 19, { amount: 100 })] : []),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const worker = villagerIdsOf(game, 1)[0]!;
  const hp = () => game.getEntityHealth(worker)!.currentHp;
  const initial = hp();
  placeCampWithVillagers(game, [worker], { x: 16, y: 16 }, 'mill');
  const task = () => gathererOf(game, worker).task;
  const ready = () => depleted || atCompletion
    ? game.getEconomyState().buildings.some(b => b.buildingType === 'mill' && b.isComplete)
    : task() === 'to-resource';
  expect(stepUntil(game, ready, 450)).toBe(true);
  expect(hp()).toBe(initial);
  const arrive = () => {
    expect(stepUntil(game, () => task() === 'gathering', 200)).toBe(true);
    return hp();
  };
  return { game, worker, initial, arrive };
}

// The shorter northern path passes (18,15) under the tower. A tree at
// (15,15) forces the longer southern walk and demonstrates it is safe.
it.each(['open', 'tree'] as const)('a Mill builder reaches berries unharmed (north: %s)', setup => {
  const { initial, arrive } = finishMill(setup);
  expect(arrive()).toBe(initial);
});

it('a right-click on the same berries replaces automatic routing with a direct order', () => {
  const { game, worker, initial, arrive } = finishMill();
  game.selectEntityById(worker);
  expect(game.issueContextCommand(22, 16)).toBe(true);
  expect(arrive()).toBeLessThan(initial);
});


// Take the safe path after walking out of shelter. Include a trip home,
// the return to the same bush and a replay from the resumed job.
it.each([false, true])('keeps both legs safe after a reload (shelter: %s)', shelter => {
  const { game, worker, initial } = finishMill();
  const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!.id;
  if (shelter) {
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
    expect(stepUntil(game, () => !game.world.getComponent(worker, 'position'), 340)).toBe(true);
    expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
  }
  const b = createSimulationBridge('naval-fixture', { savedGame: game.saveGame(), renderProjection: 'on-read' });
  if (shelter) {
    b.selectEntityById(tc);
    expect(b.issueAction('back-to-work')).toBe(true);
    b.step(100);
  }
  const fruit = b.getEconomyState().resources.find(r => r.x === 22)!.id;
  const before = b.getHudState().playerResources.food;
  const replay = createReplayWorldOnly(b.saveGame().worldSnapshot);
  let wentHome = false;
  const done = () => wentHome && gathererOf(b, worker).task === 'gathering';
  for (let i = 0; i < 960 && !done(); i++) {
    b.step(100);
    replay.step();
    wentHome ||= gathererOf(b, worker).task === 'to-dropoff';
  }
  expect(done()).toBe(true);
  expect(b.getHudState().playerResources.food).toBeGreaterThan(before);
  expect(gathererOf(b, worker).targetResourceId).toBe(fruit);
  expect(replay.getComponent(worker, 'position')).toEqual(b.world.getComponent(worker, 'position'));
  expect(replay.getComponent(worker, 'gatherer')).toEqual(gathererOf(b, worker));
  expect(b.getEntityHealth(worker)?.currentHp).toBe(initial);
});

it('skips a closer patch when the only crossing to it is under a known tower', () => {
  const { game, worker, initial, arrive } = finishMill('ford');
  const nearHome = game.getEconomyState().resources.find(r => r.x === 10)!.id;
  expect(gathererOf(game, worker).targetResourceId).toBe(nearHome);
  expect(arrive()).toBe(initial);
});

it('avoids a known tower when choosing the next patch after a manual order runs out', () => {
  const { game, worker, initial } = finishMill('depleted');
  game.selectEntityById(worker);
  expect(game.issueContextCommand(15, 17)).toBe(true);
  const second = game.getEconomyState().resources.find(r => r.x === 19)!.id;
  const returned = () => gathererOf(game, worker).targetResourceId === second && gathererOf(game, worker).carriedAmount > 1;
  expect(stepUntil(game, returned, 380)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
});

it('keeps a garrison order when the only way in is under fire', () => {
  const { game, worker, initial } = finishMill('shelter');
  const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!.id;
  game.selectEntityById(worker);
  expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
  expect(stepUntil(game, () => !game.world.getComponent(worker, 'position'), 340)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBeLessThan(initial);
});

it('does not route around a tower outside the player’s knowledge', () => {
  const { game, worker } = finishMill('hidden');
  expect(game.getRenderState().entities.some(e => e.entityType === 'watch-tower')).toBe(false);
  for (let t = 0; t < 10; t++) game.step(100);
  expect(game.world.getComponent(worker, 'position')?.y).toBe(15);
});

it('prefers a farther safe tower to crossing under fire for the Town Bell', () => {
  const { game, worker, initial } = finishMill('bell');
  const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!.id;
  game.selectEntityById(tc);
  expect(game.issueAction('ring-town-bell')).toBe(true);
  game.step(100);
  expect(stepUntil(game, () => !game.world.getComponent(worker, 'position'), 340)).toBe(true);
  expect(game.getEntityHealth(worker)?.currentHp).toBe(initial);
});

it('keeps the safe route and pays for the final berries on entering shelter', () => {
  const { game, worker, initial } = finishMill('last');
  const before = game.getHudState().playerResources.food;
  expect(stepUntil(game, () => gathererOf(game, worker).task === 'to-dropoff', 650)).toBe(true);
  expect(gathererOf(game, worker)).toMatchObject({ carriedAmount: 10, targetResourceId: null });
  const tc = game.getEconomyState().buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)!.id;
  game.selectEntityById(worker);
  expect(game.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
  expect(stepUntil(game, () => !game.world.getComponent(worker, 'position'), 450)).toBe(true);
  expect(game.getHudState().playerResources.food).toBe(before + 10);
  expect(gathererOf(game, worker).carriedAmount).toBe(0);
  const b = createSimulationBridge('naval-fixture', { savedGame: game.saveGame(), renderProjection: 'on-read' });
  b.selectEntityById(tc);
  expect(b.issueAction('back-to-work')).toBe(true);
  b.step(100);
  expect(stepUntil(b, () => gathererOf(b, worker).task === 'idle', 120)).toBe(true);
  expect(b.getEntityHealth(worker)?.currentHp).toBe(initial);
  expect(b.getHudState().playerResources.food).toBe(before + 10);
  expect(gathererOf(b, worker).automaticGather).toBeUndefined();
});

it.each([
  ['bell', 'open', 'none'], ['selected', 'open', 'none'], ['direct', 'open', 'none'],
  ['bell', 'door', 'none'], ['selected', 'door', 'none'], ['direct', 'door', 'none'],
  ['selected', 'door', 'move-after-entry'], ['direct', 'door', 'target-after-entry'],
  ['bell', 'door', 'cell-after-entry'],
  ['selected', 'door', 'build'], ['direct', 'door', 'build'],
  ['bell', 'door', 'stop'], ['selected', 'door', 'stop'], ['direct', 'door', 'stop'],
  ['bell', 'open', 'walk'], ['selected', 'door', 'walk'], ['direct', 'door', 'target'],
] as const)('shelters on the Mill completion tick then resumes foraging (%s, %s, %s)', (call, from, next) => {
  const { game, worker, initial } = finishMill(from, true);
  const town = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
  const pending = game.pendingCommands.find(c => c.type === 'unit.autoGather');
  expect(pending?.type).toBe('unit.autoGather');
  if (pending?.type !== 'unit.autoGather') throw Error('Missing berry order');
  const food = pending.data.resourceId;
  if (call === 'bell') {
    game.selectEntityById(town);
    expect(game.issueAction('ring-town-bell')).toBe(true);
  } else {
    game.selectUnitsByIds([worker]);
    expect(call === 'direct' ? game.issueContextCommandAtEntity(town, { garrison: true }) : game.issueSeekShelter()).toBe(true);
  }
  if (typeof food !== 'number') throw Error('Missing resource id');
  if (next === 'move-after-entry' || next === 'target-after-entry' || next === 'cell-after-entry') {
    game.selectUnitsByIds([worker]);
    expect(game.issueMoveCommand(11, 21, { queue: true })).toBe(true);
    if (next === 'move-after-entry') expect(game.issueMoveCommand(8, 14)).toBe(true);
    if (next === 'target-after-entry') expect(game.issueContextCommandAtEntity(food)).toBe(true);
    if (next === 'cell-after-entry') expect(game.issueContextCommand(22, 16)).toBe(true);
  } else if (next === 'build') {
    game.selectUnitsByIds([worker]);
    expect(game.beginBuildingPlacement('house')).toBe(true);
    expect(game.confirmBuildingPlacement(16, 20, { queue: true })).toBe(true);
  } else if (next === 'stop') {
    game.selectUnitsByIds([worker]);
    expect(game.issueStop()).toBe(true);
  } else if (next !== 'none') {
    game.selectUnitsByIds([worker]);
    expect(next === 'walk'
      ? game.issueMoveCommand(11, 21, { queue: true })
      : game.issueContextCommandAtEntity(food, { queue: true })).toBe(true);
  }
  const savedGame = game.saveGame();
  for (const b of [game, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
    b.step(100);
    expect(!!b.world.getComponent(worker, 'position')).toBe(from === 'open');
    if (next === 'build') {
      expect(b.getEconomyState().buildings.some(h => h.buildingType === 'house')).toBe(false);
    }
    expect(gathererOf(b, worker).shelter?.job).toMatchObject({
      kind: 'gather', target: { id: food }, automaticGather: true,
    });
    expect(gathererOf(b, worker).targetResourceId).toBeNull();
    expect(stepUntil(b, () => !b.world.getComponent(worker, 'position'), 330)).toBe(true);
    b.selectEntityById(town);
    expect(b.issueAction('back-to-work')).toBe(true);
    b.step(100);
    expect(gathererOf(b, worker)).toMatchObject({ targetResourceId: food, automaticGather: true });
    const list = new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec)).get(worker);
    if (next === 'walk' || next.endsWith('-after-entry')) expect(list).toEqual([{ move: { x: 11, y: 21 } }]);
    if (next === 'target') expect(list).toMatchObject([{ target: { id: food } }]);
    expect(stepUntil(b, () => gathererOf(b, worker).task === 'gathering', 440)).toBe(true);
    expect(b.getEntityHealth(worker)?.currentHp).toBe(initial);
  }
});

it.each(['open', 'door'] as const)('keeps Stop in force through a second shelter order (%s)', scene => {
  const { game, worker } = finishMill(scene, true, scene === 'door');
  game.selectUnitsByIds([worker]);
  if (scene === 'door') {
    const far = game.getEconomyState().buildings.find(h => h.owner === 1 && h.buildingType === 'watch-tower')!;
    expect(game.issueContextCommandAtEntity(far.id, { garrison: true })).toBe(true);
  } else expect(game.issueSeekShelter()).toBe(true);
  expect(game.issueStop()).toBe(true);
  expect(game.issueSeekShelter()).toBe(true);
  const savedGame = game.saveGame();
  for (const b of [game, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
    b.step(100);
    expect(gathererOf(b, worker).shelter?.job?.kind).toBe('idle');
    expect(stepUntil(b, () => !b.world.getComponent(worker, 'position'), 330)).toBe(true);
    const town = b.getEconomyState().buildings.find(h => h.owner === 1 && h.buildingType === 'town-center')!;
    b.selectEntityById(town.id);
    expect(b.issueAction('back-to-work')).toBe(true);
    for (let tick = 0; tick < 220; tick++) b.step(100);
    expect(gathererOf(b, worker)).toMatchObject({ task: 'idle', targetResourceId: null });
  }
});

it('stops the walk to shelter without reinstating a new foraging job', () => {
  const { game, worker } = finishMill('open', true);
  game.selectUnitsByIds([worker]);
  expect(game.issueSeekShelter()).toBe(true);
  expect(game.issueStop()).toBe(true);
  const savedGame = game.saveGame();
  for (const b of [game, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
    for (let i = 0; i < 35; i++) b.step(100);
    expect(b.world.getComponent(worker, 'position')).toMatchObject({ x: 15, y: 16 });
    expect(gathererOf(b, worker).shelter).toBeUndefined();
    expect(gathererOf(b, worker)).toMatchObject({ task: 'idle', targetResourceId: null });
  }
});

it('lets a replacement walk override a pending shelter and new foraging job', () => {
  const { game, worker } = finishMill('open', true);
  game.selectUnitsByIds([worker]);
  expect(game.issueSeekShelter()).toBe(true);
  expect(game.issueMoveCommand(11, 21)).toBe(true);
  const savedGame = game.saveGame();
  for (const b of [game, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
    expect(stepUntil(b, () => {
      const pos = b.world.getComponent(worker, 'position');
      return pos?.x === 11 && pos.y === 21;
    }, 170)).toBe(true);
    expect(gathererOf(b, worker).shelter).toBeUndefined();
    expect(gathererOf(b, worker).targetResourceId).toBeNull();
  }
});
