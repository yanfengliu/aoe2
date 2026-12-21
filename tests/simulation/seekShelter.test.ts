import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { conversionStateCodec, monkTasksCodec, researchedTechnologiesCodec, garrisonedUnitToBuildingCodec, queuedEntityOrdersCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';

type Game = ReturnType<typeof createSimulationBridge>;
const indoors = (b: Game) => new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec));
const orders = (b: Game) => new Map(codecSlotValue(b.saveGame(), unitCommandsCodec));
const queued = (b: Game, id: number) => new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec)).get(id);
function reload(b: Game) {
  const savedGame = b.saveGame();
  return createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
}

function setup(withTown = true, convert = false, threat = false) {
  const seed = 'two-groups-and-a-tower';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 25, y: 10 }, disableAi: true },
      { owner: 2, townCenter: { x: 42, y: 14 }, disableAi: true },
    ],
    spawns: [
      ...(withTown ? [ownedSpawn('town-center', 1, 25, 10, { vision: 8 })] : []),
      ownedSpawn('watch-tower', 1, 12, 10, { vision: 8 }),
      ...Array.from({ length: 7 }, (_, n) => ownedSpawn('villager', 1, 16, 7 + n, { vision: 5 })),
      ...(threat ? [ownedSpawn('militia', 2, 17, 7, { vision: 4 })] : []),
      ...(convert ? [ownedSpawn('monk', 2, 11, 10, { vision: 9 })] : []),
      ownedSpawn('archer', 1, 13, 10, { vision: 4 }),
      gaiaSpawn('berry-bush', 17, 13, { amount: 125 }),
      ownedSpawn('town-center', 2, 42, 14, { vision: 7 }),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, buildings, resources } = game.getEconomyState();
  const workers = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  const tower = buildings.find(b => b.buildingType === 'watch-tower')!.id;
  const home = buildings.find(b => b.buildingType === 'town-center' && b.owner === 1)?.id;
  const archer = units.find(u => u.unitType === 'archer')!.id;
  const food = resources.find(r => r.resourceType === 'berry-bush')!.id;
  return { game, workers, archer, tower, home, food };
}

describe('Seek Shelter for the selected workers', () => {
  it.each([true, false])('counts the first group on its way in before allocating a second group (paused=%s)', paused => {
    const { game, workers, archer, tower, home } = setup();
    expect(game.selectUnitsByIds([archer])).toBe(true);
    expect(game.issueSeekShelter()).toBe(false);
    expect(game.issueContextCommandAtEntity(tower, { garrison: true })).toBe(true);
    game.step(100);
    expect(indoors(game).get(archer)).toBe(tower);
    game.selectUnitsByIds(workers.slice(0, 3));
    expect(game.issueSeekShelter()).toBe(true);
    if (!paused) game.step(100);
    game.selectUnitsByIds(workers.slice(3, 6));
    expect(game.issueSeekShelter()).toBe(true);
    for (const b of [game, reload(game)]) {
      b.step(100);
      const routes = orders(b);
      expect(workers.map(id => routes.get(id)?.buildingRef?.id)).toEqual([tower, tower, tower, tower, home, home, undefined]);
      expect(stepBridgeUntil(b, () => b.getEconomyState().units.filter(u => u.unitType === 'villager').length === 1,
        { maxSteps: 340 })).toBe(true);
      const inside = indoors(b);
      expect(workers.map(id => inside.get(id))).toEqual([tower, tower, tower, tower, home, home, undefined]);
      expect(b.selectEntityById(home!)).toBe(true);
      expect(b.issueAction('back-to-work')).toBe(true);
      b.step(100);
      expect(indoors(b)).toEqual(new Map([[archer, tower]]));
    }
  });

  it('leaves a place for a soldier already walking to the same tower', () => {
    const { game, workers, archer, tower, home } = setup();
    game.selectUnitsByIds([archer]);
    expect(game.issueMoveCommand(14, 10)).toBe(true);
    expect(stepBridgeUntil(game, () => game.world.getComponent(archer, 'position')?.x === 14, { maxSteps: 80 })).toBe(true);
    expect(game.issueContextCommandAtEntity(tower, { garrison: true })).toBe(true);
    game.step(100);
    expect(orders(game).get(archer)?.type).toBe('garrison');
    game.selectUnitsByIds(workers.slice(0, 5));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    const routes = orders(game);
    expect(workers.slice(0, 5).map(id => routes.get(id)?.buildingRef?.id)).toEqual([tower, tower, tower, tower, home]);
  });

  it('rejects obsolete Villager identities and non-workers at the command boundary', () => {
    const { game, workers, archer } = setup();
    const unitId = workers[0]!;
    const unitGeneration = game.world.getEntityRef(unitId)!.generation;
    const check = (id: number, generation: number) => game.world.precheckCommand('unit.seekShelter', {
      unitId: id, unitGeneration: generation,
    }).accepted;
    expect(check(unitId, unitGeneration)).toBe(true);
    expect(check(unitId, unitGeneration + 1)).toBe(false);
    expect(check(archer, game.world.getEntityRef(archer)!.generation)).toBe(false);
  });

  it('preserves an interrupted load, its original target and next stop when recalled on the way', () => {
    const { game, workers, food, home } = setup();
    const worker = workers.at(-1)!;
    game.selectUnitsByIds([worker]);
    expect(game.issueContextCommandAtEntity(food)).toBe(true);
    expect(game.issueMoveCommand(19, 13, { queue: true })).toBe(true);
    const state = (b: Game) => b.world.getComponent(worker, 'gatherer')!;
    expect(stepBridgeUntil(game, () => state(game).carriedAmount === 2, { maxSteps: 140 })).toBe(true);
    const stops = queued(game, worker);
    expect(stops).toHaveLength(1);
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    expect(orders(game).get(worker)?.type).toBe('garrison');
    expect(state(game).shelter).toMatchObject({ bell: false, job: { kind: 'gather', target: { id: food } } });
    const saved = reload(game);
    for (const b of [game, saved]) {
      b.selectEntityById(home!);
      expect(b.issueAction('back-to-work')).toBe(true);
      b.step(100);
      expect(state(b)).toMatchObject({ carriedAmount: 2, targetResourceId: food });
      expect(queued(b, worker)).toEqual(stops);
      expect(stepBridgeUntil(b, () => state(b).carriedAmount > 2, { maxSteps: 160 })).toBe(true);
      expect(indoors(b).size).toBe(0);
    }
  });

  it('reports a group overflow once and leaves rejected workers on their jobs', () => {
    const { game, workers, tower, food } = setup(false);
    const foragers = workers.slice(5);
    game.selectUnitsByIds(foragers);
    expect(game.issueContextCommandAtEntity(food)).toBe(true);
    game.step(100);
    game.selectUnitsByIds(workers);
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    expect([...orders(game).values()].filter(order => order.buildingRef?.id === tower)).toHaveLength(5);
    for (const worker of foragers) expect(game.world.getComponent(worker, 'gatherer')?.targetResourceId).toBe(food);
    expect(game.consumeCommandRejection()).toMatch(/shelter/i);
    expect(game.consumeCommandRejection()).toBeNull();
  });

  it('leaves an unserved worker on the original job when all places are claimed', () => {
    const { game, workers, food } = setup(false);
    const worker = workers.at(-1)!;
    game.selectUnitsByIds([worker]);
    expect(game.issueContextCommandAtEntity(food)).toBe(true);
    game.step(100);
    game.selectUnitsByIds(workers.slice(0, 5));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    game.selectUnitsByIds([worker]);
    expect(game.issueSeekShelter()).toBe(false);
    expect(game.consumeCommandRejection()).toMatch(/shelter/i);
    game.step(100);
    expect(game.world.getComponent(worker, 'gatherer')?.targetResourceId).toBe(food);
    expect(orders(game).has(worker)).toBe(false);
  });

  it('immediately reuses a place after a worker is redirected', () => {
    const { game, workers, home, tower } = setup();
    game.selectUnitsByIds(workers.slice(0, 5));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    game.selectUnitsByIds([workers[1]!]);
    expect(game.issueMoveCommand(20, 7)).toBe(true);
    game.step(100);
    game.selectUnitsByIds(workers.slice(5));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    const routes = orders(game);
    expect(workers.map(id => routes.get(id)?.buildingRef?.id)).toEqual([tower, undefined, tower, tower, tower, tower, home]);
  });

  it.each(['selected', 'bell'])('finds another door when the tower is destroyed during a %s call', call => {
    const { game, workers, home, tower } = setup();
    const worker = workers[0]!;
    if (call === 'bell') {
      game.selectEntityById(home!);
      expect(game.issueAction('ring-town-bell')).toBe(true);
    } else {
      game.selectUnitsByIds([worker]);
      expect(game.issueSeekShelter()).toBe(true);
    }
    game.step(100);
    expect(orders(game).get(worker)?.buildingRef?.id).toBe(tower);
    game.selectEntityById(tower);
    const removed = game.world.getEntityRef(tower)!;
    expect(game.deleteSelectedEntity()).toBe(true);
    for (const b of [game, reload(game)]) {
      b.step(100);
      expect(b.world.isCurrent(removed)).toBe(false);
      expect(orders(b).get(worker)?.buildingRef?.id).toBe(home);
      expect(b.world.getComponent(worker, 'gatherer')?.shelter?.bell).toBe(call === 'bell');
      expect(stepBridgeUntil(b, () => !b.world.getComponent(worker, 'position'), { maxSteps: 220 })).toBe(true);
      expect(indoors(b).get(worker)).toBe(home);
    }
  });

  it('does not redirect an explicit order to a different building', () => {
    const { game, workers, tower } = setup();
    const worker = workers[0]!;
    game.selectUnitsByIds([worker]);
    expect(game.issueContextCommandAtEntity(tower, { garrison: true })).toBe(true);
    game.step(100);
    game.selectEntityById(tower);
    game.deleteSelectedEntity();
    game.step(100);
    expect(orders(game).get(worker)).toBeUndefined();
    expect(game.world.getComponent(worker, 'gatherer')?.shelter).toBeUndefined();
  });

  it.each([true, false])('tries another shelter or resumes work when a soldier gets the last place first (backup=%s)', backup => {
    const { game, workers, archer, tower, food, home } = setup(backup);
    const worker = workers.at(-1)!;
    game.selectUnitsByIds([worker]);
    expect(game.issueContextCommandAtEntity(food)).toBe(true);
    const state = (b: Game) => b.world.getComponent(worker, 'gatherer')!;
    expect(stepBridgeUntil(game, () => state(game).carriedAmount === 2, { maxSteps: 140 })).toBe(true);
    game.selectUnitsByIds([...workers.slice(1, 5), worker]);
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    expect(orders(game).get(worker)?.buildingRef?.id).toBe(tower);
    game.selectUnitsByIds([archer]);
    expect(game.issueContextCommandAtEntity(tower, { garrison: true })).toBe(true);
    game.step(100);
    expect(indoors(game).get(archer)).toBe(tower);
    for (const b of [game, reload(game)]) {
      expect(stepBridgeUntil(b, () => !b.world.getComponent(worker, 'position') || state(b).targetResourceId === food, { maxSteps: 320 })).toBe(true);
      if (backup) {
        expect(indoors(b).get(worker)).toBe(home);
        expect(state(b).shelter?.job).toMatchObject({ kind: 'gather', target: { id: food } });
        b.selectEntityById(home!);
        expect(b.issueAction('back-to-work')).toBe(true);
        b.step(100);
      }
      expect(state(b).shelter).toBeUndefined();
      expect(state(b).targetResourceId).toBe(food);
      expect(state(b).carriedAmount).toBe(backup ? 0 : 2);
      expect(stepBridgeUntil(b, () => state(b).carriedAmount > 2, { maxSteps: 320 })).toBe(true);
    }
  });

  it.each(['inside', 'walking', 'bell', 'release'])('keeps a ground route ahead of later work through recall (%s)', when => {
    const { game, workers, food, tower, home } = setup();
    const worker = workers.at(-1)!;
    game.selectUnitsByIds([worker]);
    expect(game.issueMoveCommand(16, 19)).toBe(true);
    expect(game.issueMoveCommand(22, 19, { queue: true })).toBe(true);
    expect(game.issueContextCommandAtEntity(food, { queue: true })).toBe(true);
    game.step(100);
    const moving = orders(game).get(worker)!;
    expect(moving).toMatchObject({ type: 'move', target: { x: 16, y: 19 }, queuedTargets: [{ x: 22, y: 19 }] });
    const after = queued(game, worker);
    expect(after).toHaveLength(1);
    if (when === 'bell') {
      game.selectEntityById(home!);
      expect(game.issueAction('ring-town-bell')).toBe(true);
    } else {
      expect(game.issueSeekShelter()).toBe(true);
    }
    game.step(100);
    if (when !== 'walking') expect(stepBridgeUntil(game, () => !game.world.getComponent(worker, 'position'),
      { maxSteps: 280 })).toBe(true);
    for (const b of [game, reload(game)]) {
      b.selectEntityById(when === 'release' ? tower : home!);
      expect(b.issueAction(when === 'release' ? 'ungarrison' : 'back-to-work')).toBe(true);
      b.step(100);
      if (when === 'release') {
        expect(orders(b).has(worker)).toBe(false);
        expect(queued(b, worker)).toBeUndefined();
        continue;
      }
      expect(orders(b).get(worker)).toMatchObject(moving);
      expect(queued(b, worker)).toEqual(after);
      for (const point of [moving.target, ...moving.queuedTargets!]) {
        expect(stepBridgeUntil(b, () => {
          const at = b.world.getComponent(worker, 'position');
          return at?.x === point.x && at.y === point.y;
        }, { maxSteps: 320 })).toBe(true);
      }
      expect(stepBridgeUntil(b, () => b.world.getComponent(worker, 'gatherer')?.targetResourceId === food, { maxSteps: 90 })).toBe(true);
    }
  });

  it('turns away as soon as a Monk converts the tower on the way in', () => {
    const { game, workers, tower, home, food } = setup(true, true);
    const worker = workers.at(-1)!;
    game.selectUnitsByIds([worker]);
    expect(game.issueContextCommandAtEntity(food)).toBe(true);
    game.step(100);
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    expect(orders(game).get(worker)?.buildingRef?.id).toBe(tower);
    const savedGame = game.saveGame();
    const monk = game.getEconomyState().units.find(u => u.unitType === 'monk')!.id;
    const state = worldStateOf(savedGame);
    state[researchedTechnologiesCodec.slot] = [[2, ['redemption']]];
    state[monkTasksCodec.slot] = [[monk, { kind: 'convert', targetEntityRef: game.world.getEntityRef(tower) }]];
    state[conversionStateCodec.slot] = [[tower, { byOwner: 2, progress: 49 }]];
    const turned = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    turned.step(100);
    expect(turned.world.getComponent(tower, 'building')?.owner).toBe(2);
    for (const b of [turned, reload(turned)]) {
      b.step(100);
      expect(orders(b).get(worker)?.buildingRef?.id).toBe(home);
      expect(b.world.getComponent(worker, 'gatherer')?.shelter?.job).toMatchObject({ kind: 'gather', target: { id: food } });
    }
  });

  it('turns away from a pending fight when the bell rings', () => {
    const { game, workers, home, tower } = setup(true, false, true);
    const worker = workers[0]!;
    game.step(100);
    expect(game.pendingCommands).toContainEqual(expect.objectContaining({
      type: 'unit.attack', data: expect.objectContaining({ unitId: worker, auto: true }),
    }));
    game.selectEntityById(home!);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    for (const b of [game, reload(game)]) {
      b.step(100);
      expect(orders(b).get(worker)).toMatchObject({ type: 'garrison', buildingRef: { id: tower } });
    }
  });

  it('Stop cancels the walk to shelter and releases the place immediately', () => {
    const { game, home, tower, workers } = setup();
    game.selectUnitsByIds(workers.slice(0, 5));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    game.selectUnitsByIds([workers[0]!]);
    expect(game.issueStop()).toBe(true);
    game.selectUnitsByIds([workers[5]!]);
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    expect(orders(game).has(workers[0]!)).toBe(false);
    expect(game.world.getComponent(workers[0]!, 'gatherer')?.shelter).toBeUndefined();
    expect(orders(game).get(workers[5]!)?.buildingRef?.id).toBe(tower);
    game.selectEntityById(home!);
    expect(game.issueStop()).toBe(false);
    expect(game.issueAction('back-to-work')).toBe(true);
    game.step(100);
    expect(orders(game).has(workers[0]!)).toBe(false);
  });

  it('Stop refuses an obsolete unit, an enemy unit or an occupant, including entry in this tick', () => {
    const { game, workers, tower, archer } = setup(true, true);
    const monk = game.getEconomyState().units.find(u => u.owner === 2)!.id;
    const stop = (id: number, inc = 0) => game.world.precheckCommand('unit.stop', {
      unitId: id, unitGeneration: game.world.getEntityRef(id)!.generation + inc,
    }).accepted;
    expect(stop(archer)).toBe(true);
    expect(stop(archer, 1)).toBe(false);
    expect(stop(monk)).toBe(false);
    const worker = workers[0]!;
    expect(game.selectUnitsByIds([worker])).toBe(true);
    expect(game.issueMoveCommand(13, 9)).toBe(true);
    expect(stepBridgeUntil(game, () => {
      const at = game.world.getComponent(worker, 'position');
      return at?.x === 13 && at.y === 9;
    }, { maxSteps: 210 })).toBe(true);
    expect(game.issueMoveCommand(12, 9)).toBe(true);
    expect(stepBridgeUntil(game, () => game.world.getComponent(worker, 'position')?.x === 12, { maxSteps: 70 })).toBe(true);
    expect(game.issueMoveCommand(18, 10)).toBe(true);
    expect(game.issueContextCommandAtEntity(tower, { garrison: true })).toBe(true);
    expect(game.issueStop()).toBe(true);
    game.step(100);
    expect(indoors(game).get(worker)).toBe(tower);
    expect(stop(worker)).toBe(false);
    expect(game.world.getComponent(worker, 'gatherer')?.shelter?.job).toMatchObject({
      kind: 'move', target: { x: 18, y: 10 },
    });
  });

  it('respects existing places when a town-wide bell follows the smaller call', () => {
    const { game, workers, home, tower } = setup();
    game.selectUnitsByIds(workers.slice(4));
    expect(game.issueSeekShelter()).toBe(true);
    game.step(100);
    game.selectEntityById(home!);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    game.step(100);
    const routes = orders(game);
    expect(workers.map(id => routes.get(id)?.buildingRef?.id)).toEqual([tower, tower, home, home, tower, tower, tower]);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    game.step(100);
    expect([...orders(game).values()].some(order => order.type === 'garrison')).toBe(false);
  });
});
