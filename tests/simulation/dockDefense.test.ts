import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { collectStaticDefences } from '../../src/game/simulation/bridge/enemyDefenceRange';
import { buildingCombatStatesCodec, researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { buildingGarrisonCapacity, canGarrisonAt } from '../../src/game/simulation/prototypeBuildingRules';
import type { AgeType, GathererComponent, ResearchableTechnologyType } from '../../src/game/simulation/types';

const seed = 'naval-fixture';
const opts = { renderProjection: 'on-read' } as const;
type Game = ReturnType<typeof createSimulationBridge>;
function run(game: Game, ticks: number) { for (let t = 0; t < ticks; ++t) game.step(100); }
const ships = (game: Game) => game.getEconomyState().units.filter(u => u.unitType === 'fishing-ship' && u.owner === 1);

function coast(age: AgeType, count = 1, enemyX = 17) {
  const naval = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(naval.width, naval.height);
  const scenario = {
    ...naval,
    starts: naval.starts.map(start => start.owner === 1 ? { ...start, startingAge: age } : start),
    spawns: [
      ownedSpawn('town-center', 1, 3, 9, { vision: 7 }),
      ownedSpawn('villager', 1, 11, 11, { vision: 6 }),
      ownedSpawn('dock', 1, 11, 8, { vision: 8 }),
      ...Array.from({ length: count }, (_, i) =>
        ownedSpawn('fishing-ship', 1, 14, 9 + i, { vision: 6 })),
      gaiaSpawn('fish', 16, 11, { amount: 150 }),
      ownedSpawn('transport-ship', 2, enemyX, 8, { vision: 7 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 7 }),
    ],
  };
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { ...opts, savedGame });
  const { buildings, units, resources } = game.getEconomyState();
  const site = (name: string) => buildings.find(b => b.owner === 1 && b.buildingType === name)!.id;
  const worker = units.find(u => u.unitType === 'villager')!.id;
  const dock = site('dock');
  const catchAt = resources.find(r => r.resourceType === 'fish')!.id;
  const enemy = units.find(u => u.owner === 2)!.id;
  const shots = (g: Game = game) => g.getInFlightProjectiles().filter(s => s.attackerId === dock);
  return { game, dock, town: site('town-center'), worker, catchAt, enemy, shots };
}

function enter(game: Game, dock: number, boats = ships(game)) {
  expect(game.selectUnitsByIds(boats.map(u => u.id))).toBe(true);
  expect(game.issueContextCommandAtEntity(dock, { garrison: true })).toBe(true);
  game.selectEntityById(dock);
}

describe('sheltering Fishing Ships', () => {
  it('allows five fishing vessels, with no shelter for passing warships or land units', () => {
    expect(buildingGarrisonCapacity('dock')).toBe(5);
    expect(canGarrisonAt('dock', 'fishing-ship')).toBe(true);
    for (const unit of ['villager', 'archer', 'galley', 'trade-cog', 'transport-ship'] as const) {
      expect(canGarrisonAt('dock', unit)).toBe(false);
    }
  });

  it('sends the worker past the closer Dock when answering the Town Bell', () => {
    const { game, dock, town } = coast('castle-age');
    game.selectEntityById(town);
    expect(game.issueAction('ring-town-bell')).toBe(true);
    run(game, 220);
    expect(game.getSelectionState().inventory).toBe('1 / 15 garrisoned');
    game.selectEntityById(dock);
    expect(game.getSelectionState().inventory).toBe('0 / 5 garrisoned');
    expect(game.getSelectionState().attack).toBeNull();
    expect(ships(game)).toHaveLength(1);
  });

  it.each([
    ['dark-age', 0, 0],
    ['feudal-age', 3, 5],
    ['castle-age', 4, 6],
    ['imperial-age', 5, 7],
  ] as const)('respects the %s arrow ceiling, bonus against ships and cooldown through save/load', (age, cap, damage) => {
    const { game, dock, shots, enemy } = coast(age, 5);
    game.selectEntityById(dock);
    expect(game.getSelectionState().attack).toBeNull();
    run(game, 12);
    expect(shots()).toHaveLength(0);
    enter(game, dock);
    for (let i = 0; i < 180 && ships(game).length; i++) game.step(100);
    expect(game.getSelectionState().inventory).toBe('5 / 5 garrisoned');
    expect(game.getSelectionState().attack).toBe(cap ? 3 : null);
    let elapsed = 0;
    while (!shots().length && elapsed++ < 35) game.step(100);
    expect(shots()).toHaveLength(cap);
    for (const shot of shots()) expect(shot).toMatchObject({ baseDamage: damage, targetId: enemy });
    const loaded = createSimulationBridge(seed, { ...opts, savedGame: game.saveGame() });
    loaded.selectEntityById(dock);
    const first = shots().map(s => s.id);
    for (let t = 1; t <= 30; t++) {
      loaded.step(100);
      game.step(100);
      expect(shots(loaded)).toEqual(shots());
      if (t < 30) expect(shots().every(s => first.includes(s.id))).toBe(true);
    }
    expect(shots()).toHaveLength(cap);
    expect(game.issueAction('ungarrison')).toBe(true);
    const last = shots().map(s => s.id);
    for (let t = 0; t < 40; t++) {
      game.step(100);
      expect(shots().every(s => last.includes(s.id))).toBe(true);
    }
    expect(game.getSelectionState().attack).toBeNull();
    expect(ships(game)).toHaveLength(5);
  });

  it('shoots only for ships already inside and obeys range at both ends', () => {
    for (const [x, count] of [[14, 0], [15, 1], [19, 1], [20, 0]] as const) {
      const { game, dock, shots } = coast('feudal-age', 1, x);
      enter(game, dock);
      game.step(100);
      expect(shots(), 'enemy at x=' + x).toHaveLength(count);
    }
  });

  it('only treats a Dock as a potential threat starting in the Feudal Age', () => {
    for (const age of ['dark-age', 'feudal-age'] as const) {
      const { game } = coast(age);
      const threats = collectStaticDefences(game.world, new BridgeStateAccessor(() => game.world));
      expect(threats.some(d => d.buildingType === 'dock')).toBe(age === 'feudal-age');
    }
  });

  it('uses Murder Holes and Heated Shot but keeps the same range and base attack after Fletching', () => {
    for (const [x, damage] of [[14, 14], [19, 14], [20, 0]] as const) {
      const { game, dock, shots } = coast('castle-age', 1, x);
      const savedGame = game.saveGame();
      if (!('state' in savedGame.worldSnapshot)) throw new Error('Missing game state');
      savedGame.worldSnapshot.state[researchedTechnologiesCodec.slot] = researchedTechnologiesCodec.serialize(
        new Map([[1, new Set<ResearchableTechnologyType>(['fletching', 'heated-shot', 'murder-holes'])]]),
      );
      const loaded = createSimulationBridge(seed, { ...opts, savedGame });
      enter(loaded, dock);
      loaded.step(100);
      expect(shots(loaded)[0]?.baseDamage ?? 0, 'enemy at x=' + x).toBe(damage);
    }
  });

  it('restores a completed Dock from a save that predates Dock fire', () => {
    const { game, dock, shots } = coast('castle-age');
    const saved = game.saveGame();
    if (!('state' in saved.worldSnapshot)) throw new Error('Missing game state');
    const state = saved.worldSnapshot.state;
    const weapons = buildingCombatStatesCodec.deserialize(state[buildingCombatStatesCodec.slot] as never);
    weapons.delete(dock);
    state[buildingCombatStatesCodec.slot] = buildingCombatStatesCodec.serialize(weapons);
    const loaded = createSimulationBridge(seed, { ...opts, savedGame: saved });
    enter(loaded, dock);
    loaded.step(100);
    expect(loaded.getSelectionState().attack).toBe(3);
    expect(shots(loaded)).toHaveLength(1);
  });

  it('keeps a trained Transport inside without treating it as a bow crew', () => {
    const game = createSimulationBridge('building-card-keys-fixture', opts);
    const dock = game.getEconomyState().buildings.find(b => b.buildingType === 'dock')!;
    game.selectEntityById(dock.id);
    game.issueContextCommandAtEntity(dock.id);
    expect(game.queueTrainUnit('transport-ship')).toBe(true);
    run(game, 600);
    expect(game.getSelectionState().inventory).toBe('1 / 5 garrisoned');
    expect(game.getSelectionState().attack).toBeNull();
    expect(game.queueTrainUnit('fishing-ship')).toBe(true);
    run(game, 400);
    expect(game.getSelectionState().inventory).toBe('2 / 5 garrisoned');
    expect(game.getSelectionState().attack).toBe(3);
    game.issueAction('ungarrison');
    run(game, 1);
    const ship = ships(game)[0]!;
    expect(ship).toBeDefined();
    game.selectEntityById(ship.id);
    game.issueMoveCommand(14, 23);
    run(game, 130);
    enter(game, dock.id);
    run(game, 180);
    expect(game.getSelectionState().inventory).toBe('1 / 5 garrisoned');
    expect(game.getEconomyState().units.some(u => u.unitType === 'transport-ship')).toBe(true);
  });

  it('keeps a sixth ship outside when all five slots are filled', () => {
    const { game, dock } = coast('imperial-age', 6);
    enter(game, dock);
    run(game, 200);
    expect(game.getSelectionState().inventory).toBe('5 / 5 garrisoned');
    expect(ships(game)).toHaveLength(1);
    game.issueAction('ungarrison');
    run(game, 1);
    expect(ships(game)).toHaveLength(6);
  });

  it('keeps the cargo and follows a fish flag on release after sailing in to shelter', () => {
    const { game, dock, catchAt } = coast('feudal-age');
    const boat = ships(game)[0]!;
    game.selectEntityById(boat.id);
    expect(game.issueContextCommandAtEntity(catchAt)).toBe(true);
    const cargo = () => game.world.getComponent<GathererComponent>(boat.id, 'gatherer')!;
    for (let i = 0; i < 480 && cargo().carriedAmount < 2; i++) game.step(100);
    const held = cargo().carriedAmount;
    expect(held).toBeGreaterThan(0);
    expect(game.issueContextCommand(11, 8, true)).toBe(true);
    game.selectEntityById(dock);
    expect(game.getSelectionState().attack).toBeNull();
    for (let i = 0; i < 200 && ships(game).length; i++) game.step(100);
    expect(game.getSelectionState().inventory).toBe('1 / 5 garrisoned');
    expect(cargo().carriedAmount).toBe(held);
    expect(game.issueContextCommandAtEntity(catchAt)).toBe(true);
    expect(game.issueAction('ungarrison')).toBe(true);
    game.step(100);
    expect(cargo().targetResourceId).toBe(catchAt);
    expect(cargo().carriedAmount).toBe(held);
  });
});
