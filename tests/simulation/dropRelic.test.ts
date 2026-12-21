import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import {
  combatStatesCodec, monkCarriedRelicCodec, monkTasksCodec, patrolRoutesCodec,
  queuedEntityOrdersCodec, researchedTechnologiesCodec, TIER_3_SLOTS,
} from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import type { CombatState } from '../../src/game/simulation/bridge/systems/systemTypes';

type Game = ReturnType<typeof createSimulationBridge>;
const hands = (game: Game) => new Map(codecSlotValue(game.saveGame(), monkCarriedRelicCodec));
const tasks = (game: Game) => new Map(codecSlotValue(game.saveGame(), monkTasksCodec));
const patrolling = (game: Game, id: number) => new Map(codecSlotValue(game.saveGame(), patrolRoutesCodec)).has(id);
const reload = (game: Game) => createSimulationBridge(game.saveGame().seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });

function setup(mode: 'open' | 'blocked' | 'shared' = 'open') {
  const shared = mode === 'shared';
  const blocked = mode !== 'open';
  const seed = 'dropping-relics';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 4, y: 4 }, startingAge: 'castle-age', disableAi: true },
      { owner: 2, townCenter: { x: 40, y: 8 }, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 4, 4, { vision: 7 }),
      ownedSpawn('monastery', 1, 4, 15),
      ownedSpawn('monk', 1, 18, 10, { vision: 11 }),
      ownedSpawn('missionary', 1, shared ? 20 : 22, 10, { vision: 11 }),
      ownedSpawn('monk', 1, 20, 13, { vision: 11 }),
      ownedSpawn('villager', 1, shared ? 22 : 20, 10, { vision: 4, startHp: 10 }),
      ownedSpawn('villager', 2, 21, 13, { vision: 4 }),
      ownedSpawn('house', 2, 20, 16),
      ownedSpawn('town-center', 2, 40, 8, { vision: 7 }),
      gaiaSpawn('relic', 19, 10, { amount: 0 }),
      gaiaSpawn('relic', shared ? 21 : 23, 10, { amount: 0 }),
      gaiaSpawn('relic', 18, 14, { amount: 0 }),
      ...shared ? [gaiaSpawn('tree', 20, 9, { amount: 100 }), gaiaSpawn('tree', 20, 11, { amount: 100 })] : [],
      ...blocked ? [[17, 10], [18, 9], [18, 11]].map(([x, y]) => gaiaSpawn('tree', x!, y!, { amount: 100 })) : [],
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, resources, buildings } = b.getEconomyState();
  const own = units.filter(u => u.owner === 1);
  const monk = own.find(u => u.x === 18)!.id;
  const rider = own.find(u => u.unitType === 'missionary')!.id;
  const injured = own.find(u => u.unitType === 'villager')!.id;
  const idle = own.find(u => u.unitType === 'monk' && u.x === 20)!.id;
  const enemy = units.find(u => u.owner === 2)!.id;
  const home = buildings.find(u => u.buildingType === 'monastery')!.id;
  const relic = (x: number) => resources.find(r => r.x === x && r.resourceType === 'relic')!.id;
  const first = relic(19), second = relic(shared ? 21 : 23), third = relic(18);
  for (const [unit, target] of [[monk, first], [rider, second]] as const) {
    expect(b.selectUnitsByIds([unit])).toBe(true);
    expect(b.issueContextCommandAtEntity(target)).toBe(true);
  }
  b.step(100);
  expect(hands(b)).toEqual(new Map([[monk, first], [rider, second]]));
  return { b, monk, rider, idle, injured, enemy, first, second, third, home };
}

describe('putting a relic down', () => {
  it('Stop ends delivery and healing but leaves the treasure in hand', () => {
    const { b, monk, first, home, idle, injured } = setup();
    b.selectUnitsByIds([monk]);
    expect(b.issueContextCommandAtEntity(home)).toBe(true);
    b.selectUnitsByIds([idle]);
    expect(b.issueContextCommandAtEntity(injured)).toBe(true);
    b.step(100);
    expect(tasks(b).get(monk)?.kind).toBe('deposit');
    expect(tasks(b).get(idle)?.kind).toBe('heal');
    const hp = b.getEntityHealth(injured)!.currentHp;
    b.selectUnitsByIds([monk, idle]);
    expect(b.issueStop()).toBe(true);
    for (const game of [b, reload(b)]) {
      for (let t = 0; t < 100; t++) game.step(100);
      expect(tasks(game).has(monk)).toBe(false);
      expect(tasks(game).has(idle)).toBe(false);
      expect(game.getEntityHealth(injured)?.currentHp).toBe(hp);
      expect(hands(game).get(monk)).toBe(first);
    }
  });

  it.each(['monk', 'rider'] as const)('keeps the %s on delivery when asked to heal, convert or take another relic', kind => {
    const setupGame = setup();
    const { b, injured, enemy, third, home } = setupGame;
    const unit = setupGame[kind];
    b.selectUnitsByIds([unit]);
    expect(b.issueContextCommandAtEntity(home)).toBe(true);
    b.step(100);
    expect(tasks(b).get(unit)?.kind).toBe('deposit');
    for (const target of [injured, enemy, third]) {
      b.issueContextCommandAtEntity(target);
      b.step(100);
      expect(tasks(b).get(unit)?.kind).toBe('deposit');
    }
    expect(hands(b).size).toBe(2);
    expect(b.getEntityHealth(injured)?.currentHp).toBe(10);
  });

  it('takes one carrier per press, including in a mixed group with the game paused', () => {
    const { b, monk, rider, idle, injured, first, second } = setup();
    b.selectUnitsByIds([idle, injured]);
    expect(b.getSelectionState().dropRelic).toBeUndefined();
    expect(b.issueDropRelic()).toBe(false);
    b.selectUnitsByIds([idle, injured, monk, rider]);
    expect(b.getSelectionState().dropRelic).toBe(true);
    expect(b.issueDropRelic()).toBe(true);
    const once = reload(b);
    once.step(100);
    expect(hands(once).size).toBe(1);
    expect(b.issueDropRelic()).toBe(true);
    expect(b.issueDropRelic()).toBe(false);
    expect(hands(b).size).toBe(2);
    for (const game of [b, reload(b)]) {
      game.step(100);
      expect(hands(game).size).toBe(0);
      expect(game.getSelectionState().dropRelic).toBeUndefined();
      for (const [id, x] of [[first, 18], [second, 22]] as const) {
        expect(game.world.getComponent(id, 'position')).toMatchObject({ x, y: 9 });
      }
      expect(game.selectUnitsByIds([rider])).toBe(true);
      expect(game.issueContextCommandAtEntity(second)).toBe(true);
      game.step(100);
      expect(hands(game)).toEqual(new Map([[rider, second]]));
    }
  });

  it('keeps a carrier on delivery when a Monk with free hands can convert that same House', () => {
    const { b, monk, idle, home } = setup();
    const savedGame = b.saveGame();
    worldStateOf(savedGame)[researchedTechnologiesCodec.slot] = [[1, ['redemption']]];
    const game = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    const house = game.getEconomyState().buildings.find(entry => entry.buildingType === 'house')!.id;
    game.selectUnitsByIds([monk]);
    expect(game.issueContextCommandAtEntity(home)).toBe(true);
    game.step(100);
    game.selectUnitsByIds([monk, idle]);
    expect(game.issueContextCommandAtEntity(house)).toBe(true);
    game.step(100);
    expect(tasks(game).get(idle)).toMatchObject({ kind: 'convert', targetEntityRef: { id: house } });
    expect(tasks(game).get(monk)).toMatchObject({ kind: 'deposit', targetEntityRef: { id: home } });
  });

  it('drops an incompatible task on load and keeps the historical behavior in old recordings', () => {
    const { b, monk, injured, first } = setup();
    const savedGame = b.saveGame();
    worldStateOf(savedGame)[monkTasksCodec.slot] = [[monk, { kind: 'heal', targetEntityRef: b.world.getEntityRef(injured) }]];
    const current = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (let tick = 0; tick < 20; tick++) current.step(100);
    expect(tasks(current).has(monk)).toBe(false);
    expect(current.getEntityHealth(injured)?.currentHp).toBe(10);
    expect(hands(current).get(monk)).toBe(first);
    delete worldStateOf(savedGame)[TIER_3_SLOTS.pendingHumanCommands];
    const world = createReplayWorldOnly(savedGame.worldSnapshot, { seed: savedGame.seed });
    for (let tick = 0; tick < 20; tick++) world.step();
    const health = combatStatesCodec.deserialize(world.getState(combatStatesCodec.slot) as Array<[number, CombatState]>);
    expect(health.get(injured)!.currentHp).toBeGreaterThan(10);
  });

  it('stands still after putting down a relic while on patrol', () => {
    const { b, monk, first } = setup();
    b.selectUnitsByIds([monk]);
    expect(b.issuePatrolCommand(30, 10)).toBe(true);
    expect(b.issueDropRelic()).toBe(true);
    b.step(100);
    expect(hands(b).has(monk)).toBe(false);
    expect(b.world.getComponent(first, 'position')).not.toMatchObject({ x: 18, y: 10 });
    expect(patrolling(b, monk)).toBe(false);
    for (let i = 0; i < 40; i++) b.step(100);
    expect(b.world.getComponent(monk, 'position')).toMatchObject({ x: 18, y: 10 });
  });

  it('ends a patrol when explicitly sent to heal someone on the spot', () => {
    const { b, idle, injured } = setup();
    b.selectUnitsByIds([idle]);
    expect(b.issuePatrolCommand(30, 10)).toBe(true);
    b.step(100);
    expect(patrolling(b, idle)).toBe(true);
    expect(b.issueContextCommandAtEntity(injured)).toBe(true);
    for (const game of [b, reload(b)]) {
      game.step(100);
      expect(patrolling(game, idle)).toBe(false);
      expect(stepBridgeUntil(game, () => game.getEntityHealth(injured)!.currentHp > 10, { maxSteps: 60 })).toBe(true);
    }
  });

  it('can heal immediately after a drop ordered in the same paused tick', () => {
    const { b, monk, injured } = setup();
    b.selectUnitsByIds([monk]);
    expect(b.issueDropRelic()).toBe(true);
    expect(b.issueContextCommandAtEntity(injured)).toBe(true);
    b.step(100);
    expect(tasks(b).get(monk)?.kind).toBe('heal');
    expect(stepBridgeUntil(b, () => b.getEntityHealth(injured)!.currentHp > 10, { maxSteps: 60 })).toBe(true);
  });

  it('stops delivery, leaves a walkable starting tile and clears the old route', () => {
    const { b, monk, first, home } = setup();
    b.selectUnitsByIds([monk]);
    expect(b.issueContextCommandAtEntity(home)).toBe(true);
    expect(b.issueMoveCommand(30, 12, { queue: true })).toBe(true);
    b.step(100);
    expect(tasks(b).get(monk)?.kind).toBe('deposit');
    expect(new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec)).has(monk)).toBe(true);
    expect(b.issueDropRelic()).toBe(true);
    b.step(100);
    expect(tasks(b).has(monk)).toBe(false);
    expect(new Map(codecSlotValue(b.saveGame(), queuedEntityOrdersCodec)).has(monk)).toBe(false);
    const cell = b.world.getComponent(monk, 'position')!;
    const relic = b.world.getComponent(first, 'position')!;
    expect(Math.abs(cell.x - relic.x) + Math.abs(cell.y - relic.y)).toBe(1);
    for (const game of [b, reload(b)]) {
      game.selectUnitsByIds([monk]);
      expect(game.issueMoveCommand(18, 13)).toBe(true);
      expect(stepBridgeUntil(game, () => game.world.getComponent(monk, 'position')!.y === 13, { maxSteps: 100 })).toBe(true);
      expect(game.world.getComponent(first, 'position')).toEqual(relic);
    }
  });

  it('reports no room, keeps the relic and tries the next available carrier in a group', () => {
    const { b, monk, injured, rider, first } = setup('blocked');
    b.selectUnitsByIds([injured]);
    expect(b.issueMoveCommand(19, 10)).toBe(true);
    expect(stepBridgeUntil(b, () => b.world.getComponent(injured, 'position')!.x === 19, { maxSteps: 80 })).toBe(true);
    b.selectUnitsByIds([monk]);
    expect(b.issuePatrolCommand(30, 10)).toBe(true);
    expect(b.issueDropRelic()).toBe(false);
    expect(b.consumeCommandRejection()).toMatch(/room/i);
    b.selectUnitsByIds([monk, rider]);
    expect(b.issueDropRelic()).toBe(true);
    b.step(100);
    expect(patrolling(b, monk)).toBe(true);
    expect(hands(b)).toEqual(new Map([[monk, first]]));
  });

  it('keeps the second relic in hand when another carrier takes the last adjacent cell', () => {
    const { b, injured, monk, rider, first, second } = setup('shared');
    b.selectUnitsByIds([injured]);
    expect(b.issueMoveCommand(21, 10)).toBe(true);
    expect(stepBridgeUntil(b, () => b.world.getComponent(injured, 'position')!.x === 21, { maxSteps: 80 })).toBe(true);
    b.selectUnitsByIds([monk]);
    expect(b.issueDropRelic()).toBe(true);
    b.selectUnitsByIds([rider]);
    expect(b.issueDropRelic()).toBe(true);
    for (const game of [b, reload(b)]) {
      game.step(100);
      expect(hands(game)).toEqual(new Map([[rider, second]]));
      expect(game.world.getComponent(first, 'position')).toMatchObject({ x: 19, y: 10 });
      expect(game.world.getComponent(second, 'position')).toMatchObject({ x: 20, y: 10 });
      expect(game.consumeCommandRejection()).toMatch(/room/i);
    }
  });

  it('refuses stale unit and relic handles and a relic belonging to a different carrier', () => {
    const { b, monk, first, second } = setup();
    const gen = (id: number) => b.world.getEntityRef(id)!.generation;
    const data = { unitId: monk, unitGeneration: gen(monk), relicId: first, relicGeneration: gen(first) };
    expect(b.world.precheckCommand('monk.dropRelic', data).accepted).toBe(true);
    for (const override of [
      { unitGeneration: gen(monk) + 1 }, { relicGeneration: gen(first) + 1 }, { relicId: second, relicGeneration: gen(second) },
    ]) expect(b.world.precheckCommand('monk.dropRelic', { ...data, ...override }).accepted).toBe(false);
  });
});
