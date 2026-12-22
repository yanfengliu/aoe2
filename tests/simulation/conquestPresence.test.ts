import { describe, expect, it } from 'vitest';

import { entityCountsByOwner, extractWinner } from '../../src/game/playtest/winnerOracle';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTransportFixture } from '../../src/game/simulation/fixtures/transport';
import { MAP_HEIGHT, MAP_WIDTH, type ScenarioSpawnSpec } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob, legacySchema1FromBridge } from './saveBlobTestUtils';

const seed = 'transport-fixture';
const home = ownedSpawn('house', 1, 5, 4);
const enemy = ownedSpawn('house', 2, 48, 20);
const options = { renderProjection: 'on-read' } as const;
function battle(spawns: ScenarioSpawnSpec[], teams?: number[]) {
  const scenario = createTransportFixture(seed);
  scenario.spawns = spawns;
  if (teams) scenario.starts = teams.map((team, i) => ({
    owner: i + 1, team, disableAi: true, townCenter: { x: 4 + i * 10, y: 4 },
  }));
  const sight = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, sight, undefined, 'live', { scenario }).saveGame();
  return createSimulationBridge(seed, { ...options, savedGame });
}

describe('conquest presence in the game and the playtest observer', () => {
  it.each([
    ['trade-cart', 30], ['trade-cog', 14], ['fishing-ship', 15], ['transport-ship', 16],
    ['farm', 30], ['fish-trap', 15], ['palisade-wall', 30], ['stone-wall', 30],
    ['palisade-gate', 30], ['stone-gate', 30], ['relic', 30],
  ] as const)('does not require the enemy %s to be destroyed', (type, x) => {
    const game = battle([home, ownedSpawn(type, 2, x, 10)]);
    game.step(100);
    const economy = game.getEconomyState();
    if (type === 'relic') {
      expect(economy.resources).toContainEqual(expect.objectContaining({ baseOwner: 2, resourceType: 'relic' }));
    } else {
      expect([...economy.units, ...economy.buildings]).toContainEqual(expect.objectContaining({ owner: 2, x, y: 10 }));
    }
    expect(game.getMatchState()).toMatchObject({ outcome: 'victory', winCondition: 'conquest' });
    expect(extractWinner(entityCountsByOwner(economy))).toEqual({ kind: 'winner', ownerId: 1 });
  });

  it.each([
    ['villager', 30], ['monk', 30], ['scout', 30], ['galley', 15], ['demolition-ship', 16],
    ['house', 30], ['outpost', 30], ['dock', 18], ['market', 30], ['wonder', 30],
  ] as const)('keeps an owner with one %s in play', (type, x) => {
    const game = battle([home, ownedSpawn(type, 2, x, 10)]);
    game.step(100);
    expect(game.getMatchState().outcome).toBe('running');
    expect(extractWinner(entityCountsByOwner(game.getEconomyState())))
      .toEqual({ kind: 'in-progress', aliveOwners: [1, 2] });
  });

  it('explains defeat when the player still has a wall and a civilian ship', () => {
    const game = battle([ownedSpawn('fishing-ship', 1, 14, 10), ownedSpawn('stone-wall', 1, 5, 4), enemy]);
    game.step(100);
    expect(game.getMatchState()).toMatchObject({
      outcome: 'defeat', winCondition: 'conquest', summary: 'You have no units or buildings left that count toward conquest.',
    });
    expect(extractWinner(entityCountsByOwner(game.getEconomyState()))).toEqual({ kind: 'winner', ownerId: 2 });
  });

  it('draws only when no side survives, even with civilian units and a started farm', () => {
    const game = battle([ownedSpawn('trade-cart', 1, 4, 10), ownedSpawn('farm', 2, 42, 12)]);
    game.step(100);
    expect(game.getMatchState()).toMatchObject({
      outcome: 'draw', winCondition: 'conquest', summary: 'No player has units or buildings left that count toward conquest.',
    });
    expect(game.getMatchState().winningPlayerIds).toEqual([]);
    expect(extractWinner(entityCountsByOwner(game.getEconomyState()))).toEqual({ kind: 'tie' });
  });

  it('reports an allied victory, including after a reload', () => {
    const original = battle([home, enemy, ownedSpawn('stone-wall', 3, 50, 28)], [7, 7, 1]);
    const game = createSimulationBridge(seed, { ...options, savedGame: original.saveGame() });
    game.step(100);
    expect(game.getMatchState().outcome).toBe('victory');
    expect(game.getMatchState().winningPlayerIds).toEqual([1, 2]);
    expect(extractWinner(entityCountsByOwner(game.getEconomyState())))
      .toEqual({ kind: 'team', teamId: 7, ownerIds: [1, 2] });
  });

  it('keeps defeat personal when only an ally survives', () => {
    const game = battle([ownedSpawn('stone-gate', 1, 5, 4), enemy, ownedSpawn('farm', 3, 50, 28)], [1, 1, 3]);
    game.step(100);
    expect(game.getMatchState().outcome).toBe('defeat');
    expect(game.getMatchState().winningPlayerIds).toEqual([2]);
    expect(extractWinner(entityCountsByOwner(game.getEconomyState()))).toEqual({ kind: 'winner', ownerId: 2 });
  });

  it('names nobody on a personal defeat when two rival sides are still standing', () => {
    const game = battle([ownedSpawn('trade-cart', 1, 5, 4), enemy, ownedSpawn('house', 3, 50, 28)], [1, 2, 3]);
    game.step(100);
    expect(game.getMatchState().outcome).toBe('defeat');
    expect(game.getMatchState().winningPlayerIds).toEqual([]);
  });

  it('keeps a match running with an ally, a defeated enemy seat and a surviving opponent', () => {
    const game = battle([home, enemy, ownedSpawn('trade-cog', 3, 14, 10), ownedSpawn('monk', 4, 53, 30)], [1, 1, 2, 2]);
    game.step(100);
    expect(game.getMatchState().outcome).toBe('running');
    expect(extractWinner(entityCountsByOwner(game.getEconomyState())))
      .toEqual({ kind: 'in-progress', aliveOwners: [1, 2, 4] });
  });

  it('counts each embarked soldier once, without giving them a map position, until their ship sinks', () => {
    const game = battle([ownedSpawn('militia', 1, 13, 10), ownedSpawn('militia', 1, 13, 11),
      ownedSpawn('transport-ship', 1, 14, 10), enemy]);
    expect(game.selectUnitsInBox(13, 10, 13, 11)).toBe(true);
    expect(game.issueContextCommand(14, 10)).toBe(true);
    for (let i = 0; i < 80; i++) game.step(100);
    const loaded = createSimulationBridge(seed, { ...options, savedGame: game.saveGame() });
    for (const match of [game, loaded]) {
      match.step(100);
      const economy = match.getEconomyState();
      expect(economy.units.map(u => u.unitType)).toEqual(['transport-ship']);
      expect(match.getMatchState().outcome).toBe('running');
      expect(entityCountsByOwner(economy)[1]).toMatchObject({ units: 2, buildings: 0 });
      expect(match.selectEntityAtCell(14, 10)).toBe(true);
      expect(match.deleteSelectedEntity()).toBe(true);
      match.step(100);
      expect(match.getMatchState().outcome).toBe('defeat');
      expect(extractWinner(entityCountsByOwner(match.getEconomyState()))).toEqual({ kind: 'winner', ownerId: 2 });
    }
  });

  it('counts a garrisoned worker once both inside and back outside', () => {
    const game = battle([ownedSpawn('town-center', 1, 5, 10), ownedSpawn('villager', 1, 4, 10), enemy]);
    expect(game.selectEntityAtCell(4, 10)).toBe(true);
    expect(game.issueContextCommand(5, 10, true)).toBe(true);
    game.step(100);
    expect(game.getEconomyState().units).toEqual([]);
    expect(entityCountsByOwner(game.getEconomyState())[1]).toMatchObject({ units: 1, buildings: 1 });
    expect(game.selectEntityAtCell(5, 10)).toBe(true);
    expect(game.issueAction('ungarrison')).toBe(true);
    game.step(100);
    expect(game.getEconomyState().units).toHaveLength(1);
    expect(entityCountsByOwner(game.getEconomyState())[1]).toMatchObject({ units: 1, buildings: 1 });
  });

  it('credits a passenger to his own seat when an old save has a converted host', () => {
    const game = battle([ownedSpawn('militia', 1, 13, 10), ownedSpawn('transport-ship', 1, 14, 10), enemy]);
    expect(game.selectEntityAtCell(13, 10)).toBe(true);
    expect(game.issueContextCommand(14, 10)).toBe(true);
    game.step(100);
    const ship = game.getEconomyState().units.find(u => u.unitType === 'transport-ship')!.id;
    const host = game.world.getComponent(ship, 'unit')!;
    game.world.runMaintenance(() => game.world.setComponent(ship, 'unit', { ...host, owner: 2 }));
    const loaded = createSimulationBridge(seed, { ...options, savedGame: asSchema2Blob(game.saveGame()) });
    loaded.step(100);
    const economy = loaded.getEconomyState();
    expect(economy.units.map(u => u.owner)).toEqual([2]);
    expect(loaded.getMatchState().outcome).toBe('running');
    expect(entityCountsByOwner(economy)).toEqual({
      1: { units: 1, buildings: 0 }, 2: { units: 0, buildings: 1 },
    });
  });

  it('continues to exclude a fishing ship after it takes shelter in its dock', () => {
    const game = battle([ownedSpawn('dock', 1, 11, 8), ownedSpawn('fishing-ship', 1, 14, 9), enemy]);
    expect(game.selectEntityAtCell(14, 9)).toBe(true);
    const dock = game.getEconomyState().buildings.find(b => b.buildingType === 'dock')!.id;
    expect(game.issueContextCommandAtEntity(dock, { garrison: true })).toBe(true);
    game.step(100);
    const economy = game.getEconomyState();
    expect(economy.units).toEqual([]);
    expect(entityCountsByOwner(economy)[1]).toMatchObject({ units: 0, buildings: 1 });
  });

  it('updates old live saves on the first tick while retaining historical recording rules', () => {
    const game = battle([home, ownedSpawn('stone-wall', 2, 48, 20)]);
    const old = asSchema2Blob(game.saveGame());
    for (const savedGame of [old, legacySchema1FromBridge(game)]) {
      const loaded = createSimulationBridge(seed, { ...options, savedGame });
      expect(loaded.getMatchState().outcome).toBe('running');
      loaded.step(100);
      expect(loaded.getMatchState().outcome).toBe('victory');
    }
    const replay = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), old, 'replay');
    replay.world.step();
    expect(replay.getMatchState().outcome).toBe('running');
    expect(extractWinner(entityCountsByOwner(replay.getEconomyState())))
      .toEqual({ kind: 'in-progress', aliveOwners: [1, 2] });
  });
});
