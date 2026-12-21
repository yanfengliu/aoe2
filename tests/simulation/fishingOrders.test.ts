import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell, setTerrainKind } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import type { GathererComponent } from '../../src/game/simulation/types';

type Game = ReturnType<typeof createSimulationBridge>;

function until(game: Game, done: () => boolean, ticks = 1200) {
  for (let t = 0; !done() && t < ticks; t++) game.step(100);
  expect(done(), 'at tick ' + game.world.tick).toBe(true);
}

function atSea(order: 'cell' | 'entity' | 'flag') {
  const game = createSimulationBridge('naval-fixture', { renderProjection: 'on-read' });
  const { buildings, resources } = game.getEconomyState();
  const dock = buildings.find(b => b.owner === 1 && b.buildingType === 'dock')!;
  // Select the second patch so that a nearest-resource fallback is observable.
  const fish = resources.find(r => r.x === 17 && r.y === 10)!;
  expect(game.selectEntityById(dock.id)).toBe(true);
  if (order === 'flag') expect(game.issueContextCommandAtEntity(fish.id)).toBe(true);
  expect(game.queueTrainUnit('fishing-ship')).toBe(true);
  const ship = () => game.getEconomyState().units.find(u => u.unitType === 'fishing-ship');
  until(game, () => !!ship());
  const id = ship()!.id;
  expect(game.selectEntityById(id)).toBe(true);
  if (order === 'entity') expect(game.issueContextCommandAtEntity(fish.id)).toBe(true);
  if (order === 'cell') expect(game.issueContextCommand(fish.x, fish.y)).toBe(true);
  game.step(100);
  const worker = () => game.world.getComponent<GathererComponent>(id, 'gatherer')!;
  return { game, worker, fish, dock, id };
}

describe('assigning an exact fishing spot', () => {
  it.each(['cell', 'entity', 'flag'] as const)('keeps working the ordered fish through delivery by %s', order => {
    const { game, worker, fish, dock } = atSea(order);
    expect(worker().targetResourceId).toBe(fish.id);
    const start = game.getHudState().playerResources.food;
    until(game, () => worker().task === 'to-dropoff');
    expect(worker().dropOffBuildingId).toBe(dock.id);
    until(game, () => game.getHudState().playerResources.food > start);
    expect(worker().targetResourceId).toBe(fish.id);
    expect(worker().hasExplicitGatherOrder).toBe(true);
    until(game, () => worker().carriedAmount > 0);
    expect(worker().targetResourceId).toBe(fish.id);
  });

  it.each(['cell', 'entity'])('never takes an open-water job on foot by %s', order => {
    const game = createSimulationBridge('naval-fixture', { renderProjection: 'on-read' });
    const { units, resources } = game.getEconomyState();
    const id = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
    const fish = resources.find(r => r.x === 17 && r.y === 10)!;
    game.selectEntityById(id);
    if (order === 'cell') game.issueContextCommand(fish.x, fish.y);
    else game.issueContextCommandAtEntity(fish.id);
    game.step(100);
    const worker = game.world.getComponent<GathererComponent>(id, 'gatherer')!;
    expect(worker.hasExplicitGatherOrder).toBe(false);
    expect(worker.targetResourceId).toBeNull();
  });
});

function coast(hasDock = true, hasMill = false, amount = 120, trap = false) {
  const seed = 'naval-fixture';
  const scenario = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const initial = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scenario,
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 8 }),
      ...(hasDock ? [ownedSpawn('dock', 1, 11, 8, { vision: 6 })] : []),
      ...(hasMill ? [ownedSpawn('mill', 1, 12, 14, { vision: 6 })] : []),
      ownedSpawn('villager', 1, 11, 12, { vision: 6 }),
      ownedSpawn('villager', 1, 13, 12, { vision: 6 }),
      ownedSpawn('fishing-ship', 1, 15, 14, { vision: 6 }),
      gaiaSpawn('berry-bush', 12, 12, { amount: 80 }),
      ...(trap
        ? [ownedSpawn('fish-trap', 1, 14, 12, { vision: 4 }), ownedSpawn('fishing-ship', 1, 18, 12, { vision: 6 })]
        : [gaiaSpawn('fish', 14, 12, { amount: 100 })]),
      gaiaSpawn('fish', 16, 14, { amount }),
      gaiaSpawn('tree', 13, 16, { amount: 100 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame: initial, renderProjection: 'on-read' });
  const { buildings, units, resources } = game.getEconomyState();
  const unit = (x: number) => units.find(u => u.owner === 1 && u.x === x)!.id;
  const node = (x: number) => resources.find(r => r.x === x)!.id;
  const town = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
  const dock = buildings.find(b => b.owner === 1 && b.buildingType === 'dock')?.id;
  const mill = buildings.find(b => b.owner === 1 && b.buildingType === 'mill')?.id;
  return { game, unit, node, town, dock, mill, seed };
}

function load(game: Game, workerId: number, targetId: number) {
  game.selectEntityById(workerId);
  expect(game.issueContextCommandAtEntity(targetId)).toBe(true);
}

function cargo(game: Game, id: number) {
  return game.world.getComponent<GathererComponent>(id, 'gatherer')!;
}

describe('the destination depends on the catch', () => {
  it.each([false, true])('sends berries to town and shore fish to the Dock on the same tick (restored %s)', restore => {
    const { game: live, unit, node, town, dock, seed } = coast();
    load(live, unit(11), node(12));
    load(live, unit(13), node(14));
    until(live, () => [11, 13].every(x => cargo(live, unit(x)).carriedAmount > 0));
    const game = restore
      ? createSimulationBridge(seed, { savedGame: live.saveGame(), renderProjection: 'on-read' })
      : live;
    game.selectUnitsByIds([unit(11), unit(13)]);
    expect(game.issueDropOffResources()).toBe(true);
    game.step(100);
    expect(cargo(game, unit(11)).dropOffBuildingId).toBe(town);
    expect(cargo(game, unit(13)).dropOffBuildingId).toBe(dock);
  });

  it('delivers shore fish to a closer Mill when the Dock is gone', () => {
    const { game, unit, node, mill } = coast(false, true);
    load(game, unit(13), node(14));
    until(game, () => cargo(game, unit(13)).carriedAmount > 0);
    expect(game.issueDropOffResources()).toBe(true);
    game.step(100);
    expect(cargo(game, unit(13)).dropOffBuildingId).toBe(mill);
  });

  it('uses the Dock for a Fishing Ship even when a Mill stands next to the water', () => {
    const { game, unit, node, dock } = coast(true, true);
    load(game, unit(15), node(16));
    until(game, () => cargo(game, unit(15)).carriedAmount > 0);
    expect(game.getSelectionState().dropOff).toBe('loaded');
    expect(game.issueDropOffResources()).toBe(true);
    game.step(100);
    expect(cargo(game, unit(15)).dropOffBuildingId).toBe(dock);
  });

  it('cannot unload a boat at a Mill in the absence of a Dock', () => {
    const { game, unit, mill } = coast(false, true);
    const id = unit(15);
    const start = game.getHudState().playerResources.food;
    game.selectEntityById(id);
    expect(game.issueContextCommand(16, 14)).toBe(true);
    until(game, () => cargo(game, id).carriedAmount > 0);
    expect(game.getSelectionState().dropOff).toBe('unavailable');
    expect(game.issueDropOffResources()).toBe(false);
    load(game, id, mill!);
    for (let tick = 0; tick < 160; tick++) game.step(100);
    expect(cargo(game, id).carriedAmount).toBeGreaterThan(0);
    expect(game.getHudState().playerResources.food).toBe(start);
    expect(cargo(game, id).delivery).toBeUndefined();
  });

  it.each(['berry', 'after fish'])('refuses a right-click delivery of produce to a Dock (%s)', kind => {
    const { game, unit, node, dock } = coast();
    const id = unit(13);
    if (kind === 'after fish') {
      load(game, id, node(14));
      until(game, () => cargo(game, id).carriedAmount > 0);
    }
    const previous = cargo(game, id).carriedAmount;
    load(game, id, node(12));
    until(game, () => cargo(game, id).carriedAmount > previous);
    load(game, id, dock!);
    game.step(100);
    expect(cargo(game, id).task).not.toBe('to-dropoff');
    expect(cargo(game, id).delivery).toBeUndefined();
  });

  it('does not assign the Fishing Ship a tree by clicking a coastal cell', () => {
    const { game, unit } = coast();
    game.selectEntityById(unit(15));
    game.issueContextCommand(13, 16);
    game.step(100);
    expect(cargo(game, unit(15)).targetResourceId).toBeNull();
  });
});

describe('carrying on at sea', () => {
  it('moves to the next patch with the last fish still on board', () => {
    const { game, unit, node } = coast(true, false, 1);
    const id = unit(15);
    const shoal = game.world.getEntityRef(node(16))!;
    load(game, id, node(16));
    until(game, () => !game.world.isCurrent(shoal));
    expect(cargo(game, id)).toMatchObject({ carriedAmount: 1, targetResourceId: node(14) });
    until(game, () => cargo(game, id).carriedAmount > 1);
  });

  it('starts fishing a completed trap and returns after unloading without another click', () => {
    const game = createSimulationBridge('fish-trap-fixture', { renderProjection: 'on-read' });
    const ship = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'fishing-ship')!;
    game.selectEntityById(ship.id);
    expect(game.beginBuildingPlacement('fish-trap')).toBe(true);
    expect(game.confirmBuildingPlacement(18, 9)).toBe(true);
    until(game, () => game.getEconomyState().resources.some(r => r.x === 18 && r.y === 9));
    const trap = game.getEconomyState().resources.find(r => r.x === 18 && r.y === 9)!;
    until(game, () => cargo(game, ship.id).targetResourceId === trap.id, 5);
    until(game, () => game.getHudState().playerResources.food > 0);
    expect(cargo(game, ship.id).targetResourceId).toBe(trap.id);
  });
});

describe('a trap by the beach', () => {
  it('can only be fished by a boat, however close it is to land', () => {
    const { game, unit, node } = coast(true, false, 120, true);
    load(game, unit(13), node(14));
    game.step(100);
    expect(cargo(game, unit(13)).targetResourceId).toBeNull();
  });

  it('takes a queued water stop before free fish when a trap is already worked', () => {
    const { game, unit, node } = coast(true, false, 120, true);
    load(game, unit(15), node(14));
    until(game, () => cargo(game, unit(15)).carriedAmount > 0);
    const next = unit(18);
    load(game, next, node(14));
    expect(game.issueMoveCommand(21, 10, { queue: true })).toBe(true);
    until(game, () => {
      const at = game.world.getComponent(next, 'position');
      return at?.x === 21 && at.y === 10;
    }, 230);
    expect(cargo(game, next)).toMatchObject({ targetResourceId: null, carriedAmount: 0 });
    expect(cargo(game, unit(15)).targetResourceId).toBe(node(14));
  });

  it('lets one boat work it and sends the next to free fish nearby', () => {
    const { game, unit, node } = coast(true, false, 120, true);
    load(game, unit(15), node(14));
    until(game, () => cargo(game, unit(15)).carriedAmount > 0);
    load(game, unit(18), node(14));
    until(game, () => cargo(game, unit(18)).carriedAmount > 0);
    expect(cargo(game, unit(15)).targetResourceId).toBe(node(14));
    expect(cargo(game, unit(18)).targetResourceId).toBe(node(16));
  });
});

it('leaves boat construction to boats when a nearby land crew finishes', () => {
  const { game, unit } = coast(false);
  const build = (id: number, kind: 'house' | 'fish-trap', x: number, y: number) => {
    expect(game.selectEntityById(id)).toBe(true);
    expect(game.beginBuildingPlacement(kind)).toBe(true);
    expect(game.confirmBuildingPlacement(x, y)).toBe(true);
    game.step(100);
  };
  build(unit(11), 'house', 11, 9);
  build(unit(15), 'fish-trap', 14, 10);
  until(game, () => game.getEconomyState().buildings.some(b => b.buildingType === 'house' && b.isComplete));
  game.step(100);
  const trap = game.getEconomyState().buildings.find(b => b.buildingType === 'fish-trap')!;
  expect(trap.isComplete).toBe(false);
  expect(game.getRenderState().entities.find(e => e.id === unit(11))?.workTarget?.id).not.toBe(trap.id);
  expect(game.getRenderState().entities.find(e => e.id === unit(15))?.activeVerb).toBe('building');
});

it.each(['cell', 'entity'])('only a Fishing Ship can pick up an abandoned trap by %s', order => {
  const { game, unit } = coast(false);
  const ship = unit(15);
  const villager = unit(13);
  game.selectEntityById(ship);
  expect(game.beginBuildingPlacement('fish-trap')).toBe(true);
  expect(game.confirmBuildingPlacement(14, 10)).toBe(true);
  game.step(100);
  const site = game.getEconomyState().buildings.find(b => b.buildingType === 'fish-trap')!;
  expect(game.issueContextCommand(16, 11)).toBe(true);
  game.step(100);
  function resume(id: number) {
    game.selectEntityById(id);
    if (order === 'cell') game.issueContextCommand(site.x, site.y);
    else game.issueContextCommandAtEntity(site.id);
    game.step(100);
    return game.getRenderState().entities.find(e => e.id === id)?.activeVerb;
  }
  expect(resume(villager)).not.toBe('building');
  expect(resume(ship)).toBe('building');
  until(game, () => cargo(game, ship).targetResourceId === site.id);
  until(game, () => cargo(game, ship).carriedAmount > 0);
});

function corners() {
  const seed = 'naval-fixture';
  const base = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(base.width, base.height);
  const terrain = base.terrain.map(row => [...row]);
  terrain[13]![13] = createTerrainCell(13, 13, 'water');
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...base, terrain,
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 7 }),
      ownedSpawn('villager', 1, 12, 12, { vision: 6 }),
      ownedSpawn('dock', 1, 11, 17, { vision: 8 }),
      gaiaSpawn('fish', 14, 13, { amount: 100 }),
      gaiaSpawn('fish', 17, 14, { amount: 120 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  return createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
}

it('launches and unloads when only a corner of the Dock touches the bay', () => {
  const game = corners();
  const state = game.getEconomyState();
  const dock = state.buildings.find(b => b.buildingType === 'dock')!;
  const fish = state.resources.find(r => r.x === 17)!;
  game.selectEntityById(dock.id);
  expect(game.issueContextCommandAtEntity(fish.id)).toBe(true);
  expect(game.queueTrainUnit('fishing-ship')).toBe(true);
  const ship = () => game.getEconomyState().units.find(u => u.unitType === 'fishing-ship');
  until(game, () => !!ship(), 410);
  expect(ship()).toMatchObject({ x: 14, y: 16 });
  const start = game.getHudState().playerResources.food;
  until(game, () => game.getHudState().playerResources.food > start);
  expect(cargo(game, ship()!.id).targetResourceId).toBe(fish.id);
});

it('reaches wild fish with only a diagonal shoreline and stays on land', () => {
  const game = corners();
  const state = game.getEconomyState();
  const id = state.units.find(u => u.unitType === 'villager')!.id;
  load(game, id, state.resources.find(r => r.x === 14)!.id);
  until(game, () => cargo(game, id).carriedAmount > 0, 180);
  expect(game.world.getComponent(id, 'position')).toMatchObject({ x: 13, y: 12 });
});

it('keeps a ship at its ordered water cell after arrival instead of redirecting to land', () => {
  const game = createSimulationBridge('naval-fixture', { renderProjection: 'on-read' });
  const dock = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'dock')!;
  game.selectEntityById(dock.id);
  expect(game.issueContextCommand(17, 11)).toBe(true);
  expect(game.queueTrainUnit('fishing-ship')).toBe(true);
  const boat = () => game.getEconomyState().units.find(u => u.unitType === 'fishing-ship');
  until(game, () => boat()?.x === 17 && boat()?.y === 11, 560);
  for (let i = 0; i < 180; ++i) game.step(100);
  expect(boat()).toMatchObject({ x: 17, y: 11, task: 'idle' });
});

it('shelters an approaching boat at a corner and releases it into the same bay', () => {
  const game = corners();
  const dock = game.getEconomyState().buildings.find(b => b.buildingType === 'dock')!;
  game.selectEntityById(dock.id);
  expect(game.queueTrainUnit('fishing-ship')).toBe(true);
  const boat = () => game.getEconomyState().units.find(u => u.unitType === 'fishing-ship');
  until(game, () => !!boat(), 410);
  const id = boat()!.id;
  game.selectEntityById(id);
  expect(game.issueMoveCommand(18, 12)).toBe(true);
  until(game, () => boat()?.x === 18 && boat()?.y === 12);
  expect(game.issueContextCommandAtEntity(dock.id, { garrison: true })).toBe(true);
  until(game, () => !boat());
  game.selectEntityById(dock.id);
  expect(game.getSelectionState().inventory).toBe('1 / 5 garrisoned');
  expect(game.issueAction('ungarrison')).toBe(true);
  game.step(100);
  expect(boat()).toMatchObject({ id, x: 14, y: 16 });
});


it.each(['unload', 'shelter'])('takes the near corner of the Dock to %s', job => {
  const seed = 'naval-fixture';
  const base = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(base.width, base.height);
  const terrain = createGrassFixtureTerrain();
  for (let x = 10; x <= 14; x++) setTerrainKind(terrain, x, 15, 'water');
  for (const x of [10, 14]) setTerrainKind(terrain, x, 16, 'water');
  setTerrainKind(terrain, 14, 14, 'water');
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...base, terrain,
    spawns: [
      ownedSpawn('town-center', 1, 5, 8, { vision: 10 }),
      ownedSpawn('dock', 1, 11, 17, { vision: 8 }),
      ownedSpawn('fishing-ship', 1, 14, 15, { vision: 5 }),
      gaiaSpawn('fish', 14, 14, { amount: 100 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 4 }),
    ],
  } }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, buildings, resources } = game.getEconomyState();
  const ship = units.find(u => u.unitType === 'fishing-ship')!.id;
  const dock = buildings.find(b => b.buildingType === 'dock')!.id;
  const before = game.getHudState().playerResources.food;
  if (job === 'unload') {
    load(game, ship, resources.find(r => r.resourceType === 'fish')!.id);
    until(game, () => cargo(game, ship).carriedAmount === 1, 120);
  }
  game.selectEntityById(ship);
  expect(game.issueContextCommandAtEntity(dock, { garrison: job === 'shelter' })).toBe(true);
  // One tile to the right corner, five to the left one.
  for (let i = 0; i < 24; i++) game.step(100);
  if (job === 'shelter') {
    expect(game.getEconomyState().units.some(u => u.id === ship)).toBe(false);
  } else {
    expect(cargo(game, ship).carriedAmount).toBe(0);
    expect(game.getHudState().playerResources.food).toBe(before + 1);
    expect(game.world.getComponent(ship, 'position')).toEqual({ x: 14, y: 16 });
  }
});
