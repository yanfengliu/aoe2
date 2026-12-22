import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createTransportFixture } from '../../src/game/simulation/fixtures/transport';
import { garrisonedUnitToBuildingCodec, monkCarriedRelicCodec, trebuchetPackStatesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { codecSlotValue } from './saveBlobTestUtils';
import { gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

const seed = 'transport-fixture';
type Game = ReturnType<typeof createSimulationBridge>;

function crossing(people: ReturnType<typeof ownedSpawn>[], ships = [ownedSpawn('transport-ship', 1, 14, 10)]) {
  const base = createTransportFixture(seed);
  const scenario = { ...base, spawns: [base.spawns[0]!, ...people, ...ships, base.spawns.at(-1)!] };
  const world = createWorld(seed, new LayeredVisibilityMap(base.width, base.height), undefined, 'live', { scenario });
  const b = createSimulationBridge(seed, { savedGame: world.saveGame(), renderProjection: 'on-read' });
  const own = b.getEconomyState().units.filter(u => u.owner === 1);
  return { b, crew: own.filter(u => u.unitType !== 'transport-ship').map(u => u.id), ship: own.find(u => u.unitType === 'transport-ship')!.id };
}

const at = (b: Game, id: number) => b.world.getComponent(id, 'position');
const restore = (b: Game) => createSimulationBridge(seed, { savedGame: b.saveGame(), renderProjection: 'on-read' });

function ticks(b: Game, count: number) {
  for (let n = 0; n < count; n++) b.step(100);
}

it.each(['hull', 'cell', 'queued hull', 'queued cell'])('walks to the ship via %s, then crosses', route => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 9, 14)]);
  const actor = crew[0]!;
  b.selectUnitsByIds(crew);
  const queue = route.startsWith('queued');
  if (queue) expect(b.issueMoveCommand(9, 8)).toBe(true);
  const clicked = route.endsWith('hull')
    ? b.issueContextCommandAtEntity(ship, { queue })
    : b.issueContextCommand(14, 10, false, queue);
  expect(clicked).toBe(true);
  ticks(b, 6);
  expect(at(b, actor)).toBeDefined();
  if (!queue) expect(b.getSelectionState().activity).toEqual({
    verb: 'garrisoning', target: { kind: 'unit', type: 'transport-ship' },
  });
  for (const game of [b, restore(b)]) {
    let visited = false;
    let last = at(game, actor);
    for (let tick = 0; tick < 300 && at(game, actor); tick++) {
      last = at(game, actor);
      if (last?.x === 9 && last.y === 8) visited = true;
      game.step(100);
    }
    if (queue) expect(visited).toBe(true);
    expect(at(game, actor)).toBeUndefined();
    expect(last).toMatchObject({ x: 13, y: 10 });
    expect(game.getSelectionState().selectedEntityIds).not.toContain(actor);
    game.selectUnitsByIds([ship]);
    if (queue) expect(game.issueMoveCommand(15, 14)).toBe(true);
    expect(game.issueContextCommand(18, 10, false, queue)).toBe(true);
    ticks(game, 3);
    expect(at(game, actor)).toBeUndefined();
    const loaded = restore(game);
    let waypoint = false;
    for (let t = 0; t < 350 && !at(loaded, actor); t++) {
      const boat = at(loaded, ship)!;
      if (boat.x === 15 && boat.y === 14) waypoint = true;
      loaded.step(100);
    }
    if (queue) expect(waypoint).toBe(true);
    expect(at(loaded, ship)).toMatchObject({ x: 17, y: 10 });
    expect(at(loaded, actor)).toMatchObject({ x: 18, y: 10 });
  }
});

it('sails back to collect a Monk and lets him follow a queued order after landing', () => {
  const { b, crew, ship } = crossing([ownedSpawn('monk', 1, 10, 11)], [ownedSpawn('transport-ship', 1, 17, 10)]);
  const monk = crew[0]!;
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  expect(b.issueMoveCommand(21, 13, { queue: true })).toBe(true);
  expect(stepBridgeUntil(b, () => !at(b, monk), { maxSteps: 275 })).toBe(true);
  expect(at(b, ship)?.x).toBe(14);
  ticks(b, 25);
  const game = restore(b);
  game.selectUnitsByIds([ship]);
  expect(game.issueContextCommand(18, 10)).toBe(true);
  ticks(game, 200);
  expect(at(game, monk)).toMatchObject({ x: 21, y: 13 });
});

it('repairs an injured ship with a plain order and boards the same ship with Alt', () => {
  const { b, crew, ship } = crossing([ownedSpawn('villager', 1, 11, 10)], [
    ownedSpawn('transport-ship', 1, 14, 10, { startHp: 42 }),
  ]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 55);
  expect(b.getEntityHealth(ship)!.currentHp).toBeGreaterThan(42);
  expect(at(b, crew[0]!)).toBeDefined();
  expect(b.issueContextCommandAtEntity(ship, { garrison: true })).toBe(true);
  ticks(b, 15);
  expect(at(b, crew[0]!)).toBeUndefined();
});

it('lets Stop cancel the walk without losing a passenger on land', () => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 9, 14)]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 20);
  const position = { ...at(b, crew[0]!)! };
  expect(position.x + position.y).toBeLessThan(27);
  expect(b.issueStop()).toBe(true);
  ticks(b, 150);
  expect(at(b, crew[0]!)).toMatchObject(position);
});

it('does not leave invisible units or population behind when a loaded transport sinks', () => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 13, 10)]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommand(14, 10)).toBe(true);
  b.step(100);
  expect(at(b, crew[0]!)).toBeUndefined();
  b.selectUnitsByIds([ship]);
  const vessel = b.world.getEntityRef(ship)!;
  const passenger = b.world.getEntityRef(crew[0]!)!;
  expect(b.deleteSelectedEntity()).toBe(true);
  b.step(100);
  expect(b.world.isCurrent(vessel)).toBe(false);
  expect(b.world.isCurrent(passenger)).toBe(false);
  expect(b.getHudState().population.current).toBe(0);
});

it.each([14, 16])('waits for the arriving party before a queued crossing from x=%i', x => {
  const { b, crew, ship } = crossing([
    ownedSpawn('militia', 1, 12, 10), ownedSpawn('villager', 1, 9, 17),
  ], [ownedSpawn('transport-ship', 1, x, 10)]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  b.selectUnitsByIds([ship]);
  expect(b.issueContextCommand(18, 10, false, true)).toBe(true);
  b.step(100);
  for (const game of [b, restore(b)]) {
    const seen = new Set<number>();
    for (let i = 1; i < 320; i++) {
      game.step(100);
      for (const id of crew) if (!at(game, id)) seen.add(id);
    }
    expect(seen.size).toBe(2);
    for (const id of crew) expect(at(game, id)?.x).toBeGreaterThanOrEqual(18);
  }
});

it.each(['Stop', 'move', 'patrol'])('cancels the old passengers on %s before a new pickup at the same cell', order => {
  const { b, crew, ship } = crossing(Array.from({ length: 6 }, (_, i) => ownedSpawn('militia', 1, 10, 8 + i)));
  const old = crew.slice(0, 5);
  const last = crew[5]!;
  b.selectUnitsByIds(old);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 8);
  const positions = old.map(id => ({ ...at(b, id)! }));
  b.selectUnitsByIds([ship]);
  if (order === 'Stop') expect(b.issueStop()).toBe(true);
  if (order === 'move') expect(b.issueContextCommand(16, 20)).toBe(true);
  if (order === 'patrol') expect(b.issuePatrolCommand(16, 20)).toBe(true);
  b.selectUnitsByIds([last]);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  for (const game of [b, restore(b)]) {
    ticks(game, 220);
    expect(at(game, last)).toBeUndefined();
    expect(old.map(id => at(game, id))).toMatchObject(positions);
  }
});

it.each(['hull', 'cell', 'queued hull', 'queued cell'])('ignores a selected ship in its own %s pickup', how => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 9, 14)]);
  const queue = how.startsWith('queued');
  b.selectUnitsByIds([...crew, ship]);
  expect(how.endsWith('hull') ? b.issueContextCommandAtEntity(ship, { queue }) :
    b.issueContextCommand(14, 10, false, queue)).toBe(true);
  ticks(b, 180);
  expect(at(b, crew[0]!)).toBeUndefined();
  expect(at(b, ship)).toMatchObject({ x: 14, y: 10 });
});

it('only offers Unload for an all-transport selection', () => {
  const { b, crew, ship } = crossing([
    ownedSpawn('militia', 1, 13, 10), ownedSpawn('sheep', 1, 12, 10, { amount: 100, vision: 3 }),
  ], [ownedSpawn('transport-ship', 1, 14, 10, { vision: 5 }), ownedSpawn('transport-ship', 1, 14, 11, { vision: 5 })]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 3);
  expect(b.selectUnitsInBox(14, 10, 14, 11)).toBe(true);
  expect(b.getSelectionState().selectedCount).toBe(2);
  expect(b.getSelectionState().unitOrders).toContain('unload');
  const sheep = b.getEconomyState().resources.find(r => r.resourceType === 'sheep')!;
  expect(b.addUnitsToSelection([sheep.id])).toBe(true);
  expect(b.getSelectionState().selectedCount).toBe(3);
  expect(b.getSelectionState().unitOrders).not.toContain('unload');
});

it('cancels a pickup when the ship is explicitly stopped', () => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 9, 14)]);
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 8);
  b.selectUnitsByIds([ship]);
  expect(b.issueStop()).toBe(true);
  ticks(b, 220);
  expect(at(b, crew[0]!)).toBeDefined();
});

it.each([false, true])('reserves space and spreads excess passengers to a nearby ship unless Ctrl is held (%s)', only => {
  const { b, crew, ship } = crossing(Array.from({ length: 6 }, (_, index) => ownedSpawn('militia', 1, 10, 8 + index)), [
    ownedSpawn('transport-ship', 1, 14, 10), ownedSpawn('transport-ship', 1, 14, 12),
  ]);
  const other = b.getEconomyState().units.find(u => u.unitType === 'transport-ship' && u.id !== ship)!.id;
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship, { forceAttack: only })).toBe(true);
  ticks(b, 230);
  expect(crew.filter(id => at(b, id))).toHaveLength(only ? 1 : 0);
  b.selectUnitsByIds([ship]);
  expect(b.issueContextCommand(18, 10)).toBe(true);
  b.selectUnitsByIds([other]);
  expect(b.issueContextCommand(18, 18)).toBe(true);
  ticks(b, 250);
  expect(crew.filter(id => (at(b, id)?.x ?? 0) >= 18)).toHaveLength(only ? 5 : 6);
  expect(crew.filter(id => at(b, id)?.y === 18)).toHaveLength(only ? 0 : 1);
});

it('keeps overflow aboard on a one-cell beach and lets a second order land it', () => {
  const { b, crew, ship } = crossing([
    ownedSpawn('militia', 1, 13, 10), ownedSpawn('militia', 1, 13, 11),
    ownedSpawn('stone-wall', 1, 18, 9), ownedSpawn('stone-wall', 1, 18, 11), ownedSpawn('stone-wall', 1, 19, 10),
  ]);
  b.selectUnitsByIds(crew.slice(0, 2));
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 80);
  b.selectUnitsByIds([ship]);
  expect(b.issueContextCommand(18, 10)).toBe(true);
  ticks(b, 100);
  const passengers = crew.slice(0, 2);
  expect(passengers.filter(id => at(b, id))).toHaveLength(1);
  expect(b.issueContextCommand(18, 15)).toBe(true);
  ticks(b, 110);
  expect(passengers.map(id => at(b, id)?.y).sort()).toEqual([10, 15]);
});

it('does not leak a queued boarding order to the new owner of a converted ship', () => {
  const { b, crew, ship } = crossing([ownedSpawn('militia', 1, 9, 11)]);
  b.selectUnitsByIds(crew);
  expect(b.setSelectionStance('no-attack')).toBe(true);
  expect(b.issueMoveCommand(9, 15)).toBe(true);
  expect(b.issueContextCommandAtEntity(ship, { queue: true })).toBe(true);
  b.step(100);
  const host = b.world.getComponent(ship, 'unit')!;
  b.world.runMaintenance(() => b.world.setComponent(ship, 'unit', { ...host, owner: 2 }));
  const game = restore(b);
  ticks(game, 180);
  expect(at(game, crew[0]!)).toMatchObject({ x: 9, y: 15 });
});

it.each(['Seek', 'Bell', 'recall others'])('%s distinguishes walking to a ship from taking shelter', order => {
  const { b, crew, ship } = crossing([ownedSpawn('villager', 1, 11, 16), ownedSpawn('villager', 1, 9, 11)]);
  const worker = crew[0]!;
  const town = b.getEconomyState().buildings.find(s => s.owner === 1 && s.buildingType === 'town-center')!;
  b.selectUnitsByIds([worker]);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 2);
  if (order === 'Seek') expect(b.issueSeekShelter()).toBe(true);
  if (order === 'Bell') {
    expect(b.selectEntityAtCell(town.x, town.y)).toBe(true);
    expect(b.issueAction('ring-town-bell')).toBe(true);
  }
  if (order === 'recall others') {
    expect(b.selectEntityAtCell(town.x, town.y)).toBe(true);
    expect(b.getSelectionState().actionOptions).not.toContain('back-to-work');
    b.selectUnitsByIds([crew[1]!]);
    expect(b.issueSeekShelter()).toBe(true);
    ticks(b, 2);
    expect(b.selectEntityAtCell(town.x, town.y)).toBe(true);
    expect(b.issueAction('back-to-work')).toBe(true);
  }
  ticks(b, 210);
  expect(at(b, worker)).toBeUndefined();
  const hidden = new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec));
  expect(hidden.get(worker)).toBe(order === 'recall others' ? ship : town.id);
});

it.each(['land', 'sink'])('keeps a relic with a passenger until the ship can %s', how => {
  const { b, crew, ship } = crossing([
    ownedSpawn('monk', 1, 12, 10, { vision: 7 }), gaiaSpawn('relic', 12, 9, { amount: 0 }),
  ]);
  const monk = crew[0]!;
  const relic = b.getEconomyState().resources.find(r => r.resourceType === 'relic')!.id;
  b.selectUnitsByIds([monk]);
  expect(b.issueContextCommandAtEntity(relic)).toBe(true);
  expect(stepBridgeUntil(b, () => !!b.getSelectionState().dropRelic, { maxSteps: 120 })).toBe(true);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  expect(stepBridgeUntil(b, () => !at(b, monk), { maxSteps: 170 })).toBe(true);
  const held = (game: Game) => new Map(codecSlotValue(game.saveGame(), monkCarriedRelicCodec)).get(monk);
  for (const game of [b, restore(b)]) {
    expect(held(game)).toBe(relic);
    game.selectUnitsByIds([ship]);
    expect(game.issueContextCommand(17, 10)).toBe(true);
    ticks(game, 85);
    expect(held(game)).toBe(relic);
    expect(at(game, relic)).toMatchObject({ x: 17, y: 10 });
    if (how === 'land') {
      expect(game.issueContextCommand(18, 10)).toBe(true);
      ticks(game, 5);
      game.selectUnitsByIds([monk]);
      expect(game.getSelectionState().dropRelic).toBe(true);
      expect(at(game, relic)).toMatchObject({ x: 18, y: 10 });
    } else {
      expect(game.deleteSelectedEntity()).toBe(true);
      ticks(game, 2);
      expect(held(game)).toBeUndefined();
      expect(at(game, relic)).toMatchObject({ x: 18, y: 10 });
    }
  }
});

it('boards an already packed Trebuchet beside the hull before a same-pause departure', () => {
  const { b, crew, ship } = crossing([ownedSpawn('trebuchet', 1, 13, 10)]);
  const id = crew[0]!;
  b.selectUnitsByIds(crew);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  b.selectUnitsByIds([ship]);
  expect(b.issueContextCommand(18, 10)).toBe(true);
  for (const game of [b, restore(b)]) {
    ticks(game, 2);
    expect(at(game, id)).toBeUndefined();
    ticks(game, 150);
    expect(at(game, id)).toMatchObject({ x: 18, y: 10 });
  }
});

it.each([9, 13])('packs a deployed Trebuchet at x=%i before walking or boarding', x => {
  const { b, crew, ship } = crossing([ownedSpawn('trebuchet', 1, x, 10, { vision: 20 }), ownedSpawn('house', 2, 20, 10)]);
  const id = crew[0]!;
  const gear = (game: Game) => new Map(codecSlotValue(game.saveGame(), trebuchetPackStatesCodec)).get(id)!;
  b.selectUnitsByIds(crew);
  const house = b.getEconomyState().buildings.find(s => s.buildingType === 'house')!;
  expect(b.issueContextCommandAtEntity(house.id)).toBe(true);
  ticks(b, 80);
  expect(gear(b).packed).toBe(false);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 18);
  expect(at(b, id)).toMatchObject({ x, y: 10 });
  expect(gear(b).transitionTicksRemaining).toBeGreaterThan(0);
  const game = restore(b);
  expect(stepBridgeUntil(game, () => !at(game, id), { maxSteps: 340 })).toBe(true);
  expect(gear(game)).toMatchObject({ packed: true, transitionTicksRemaining: 0 });
});

it.each(['Stop', 'move', 'sink'])('ends a passenger’s packing transition on ship %s', action => {
  const x = action === 'move' ? 9 : 13;
  const { b, crew, ship } = crossing([ownedSpawn('trebuchet', 1, x, 10, { vision: 20 }), ownedSpawn('house', 2, 20, 10)]);
  const id = crew[0]!;
  const gear = (game: Game) => new Map(codecSlotValue(game.saveGame(), trebuchetPackStatesCodec)).get(id)!;
  b.selectUnitsByIds(crew);
  expect(b.setSelectionStance('no-attack')).toBe(true);
  const house = b.getEconomyState().buildings.find(s => s.buildingType === 'house')!;
  expect(b.issueContextCommandAtEntity(house.id)).toBe(true);
  ticks(b, 80);
  expect(gear(b).packed).toBe(false);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  ticks(b, 18);
  expect(gear(b).transitionTicksRemaining).toBeGreaterThan(0);
  b.selectUnitsByIds([ship]);
  if (action === 'Stop') expect(b.issueStop()).toBe(true);
  if (action === 'move') expect(b.issueMoveCommand(16, 20)).toBe(true);
  if (action === 'sink') expect(b.deleteSelectedEntity()).toBe(true);
  for (const game of [b, restore(b)]) {
    ticks(game, 80);
    expect(gear(game)).toMatchObject({ packed: false, transitionTicksRemaining: 0 });
    expect(at(game, id)).toMatchObject({ x, y: 10 });
    game.selectUnitsByIds([id]);
    expect(game.issueMoveCommand(x, 13)).toBe(true);
    expect(stepBridgeUntil(game, () => at(game, id)?.y === 13, { maxSteps: 220 })).toBe(true);
    expect(gear(game).packed).toBe(true);
  }
});
