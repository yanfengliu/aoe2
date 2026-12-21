// SHIFT-QUEUED ENTITY ORDERS (spec §9.3, v0.3.141): AoE2's other half of the
// waypoint chain. Shift+right-click on an ENTITY appends a context order that
// fires when the current one COMPLETES — gather after gather, kill after
// kill — where v0.3.125/126 only chained ground legs and construction sites.
// A plain order replaces the whole chain, as in AoE2.

import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { SHARED_FARM_SEED, SHARED_PILE_SEED } from '../../src/game/simulation/fixtures/economyBasics/sharedGathering';
import type { GathererComponent } from '../../src/game/simulation/types';

type Bridge = ReturnType<typeof createSimulationBridge>;

function run(bridge: Bridge, ticks: number): void {
  for (let index = 0; index < ticks; index += 1) bridge.step(100);
}

function resourceAmount(bridge: Bridge, id: number): number {
  const resource = bridge.getEconomyState().resources.find((entry) => entry.id === id);
  return resource?.amount ?? 0;
}

function findResource(bridge: Bridge, x: number, y: number) {
  const resource = bridge.getEconomyState().resources.find(
    (entry) => entry.x === x && entry.y === y,
  );
  if (!resource) throw new Error(`no resource at ${x},${y}`);
  return resource;
}

function villagers(bridge: Bridge) {
  return bridge.getEconomyState().units
    .filter((unit) => unit.owner === 1 && unit.unitType === 'villager')
    .sort((a, b) => a.id - b.id);
}

function selectVillager(bridge: Bridge): void {
  const villager = villagers(bridge)[0];
  if (!villager) throw new Error('no villager');
  expect(bridge.selectUnitsByIds([villager.id])).toBe(true);
}

describe('shift-queued gather chain', () => {
  it('switches to the QUEUED tree when the bush exhausts, beating the same-type auto-rotate', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const smallBush = findResource(bridge, 13, 12);
    const bigBush = findResource(bridge, 15, 12);
    const tree = findResource(bridge, 12, 14);

    selectVillager(bridge);
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);

    // The 20-food bush exhausts, the carry banks at the mill, and the QUEUED
    // tree order must fire — auto-rotate alone would walk to the second bush.
    run(bridge, 1200);
    expect(resourceAmount(bridge, smallBush.id)).toBe(0);
    expect(resourceAmount(bridge, tree.id)).toBeLessThan(150);
    expect(resourceAmount(bridge, bigBush.id)).toBe(200);
  }, 60_000);

  it.each([false, true])('skips a second order on the bush that just ran out (later order %s)', later => {
    const seed = 'queued-orders-fixture';
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const patch = findResource(game, 13, 12);
    const other = findResource(game, 15, 12);
    const tree = findResource(game, 12, 14);
    selectVillager(game);
    expect(game.issueContextCommandAtEntity(patch.id)).toBe(true);
    expect(game.issueContextCommandAtEntity(patch.id, { queue: true })).toBe(true);
    if (later) expect(game.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
    run(game, 320);
    expect(resourceAmount(game, patch.id)).toBeGreaterThan(0);
    const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    run(b, 880);
    expect(resourceAmount(b, patch.id)).toBe(0);
    const next = later ? tree : other;
    const untouched = later ? other : tree;
    expect(resourceAmount(b, next.id)).toBeLessThan(next.amount);
    expect(resourceAmount(b, untouched.id)).toBe(untouched.amount);
  });

  it.each([false, true])('keeps the first Shift waypoint when a coworker takes the last berry (reverse %s)', reverse => {
    const seed = 'queued-orders-fixture';
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const crew = villagers(game);
    const [first, next] = reverse ? crew.reverse() : crew;
    const bush = findResource(game, 13, 12);
    const other = findResource(game, 15, 12);
    expect(game.selectEntityById(first.id)).toBe(true);
    expect(game.issueContextCommandAtEntity(bush.id)).toBe(true);
    for (let t = 0; t < 1000 && resourceAmount(game, bush.id) > 1; t++) game.step(100);
    // Join near the end of the last gathering cycle. The second worker
    // has no load to deliver when the first takes the final berry.
    run(game, 24);
    expect(resourceAmount(game, bush.id)).toBe(1);
    const id = next.id;
    expect(game.selectEntityById(id)).toBe(true);
    expect(game.issueContextCommandAtEntity(bush.id)).toBe(true);
    expect(game.issueMoveCommand(11, 16, { queue: true })).toBe(true);
    expect(game.issueContextCommandAtEntity(other.id, { queue: true })).toBe(true);
    game.step(100);
    const read = (b: Bridge) => b.world.getComponent<GathererComponent>(id, 'gatherer')!;
    expect(read(game).targetResourceId).toBe(bush.id);
    const loaded = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (const b of [game, loaded]) {
      let visited = false;
      for (let t = 0; t < 400; t++) {
        b.step(100);
        const p = b.world.getComponent<{ x: number; y: number }>(id, 'position')!;
        if (p.x === 11 && p.y === 16) visited = true;
        if (read(b).targetResourceId === other.id) break;
      }
      expect.soft(visited, 'the worker skipped the queued walk').toBe(true);
      expect(resourceAmount(b, bush.id)).toBe(0);
      expect(read(b).targetResourceId).toBe(other.id);
      for (let t = 0; t < 400 && !read(b).carriedAmount; t++) b.step(100);
      expect(read(b).carriedAmount).toBeGreaterThan(0);
    }
  });

  it('a plain order wipes the queued chain', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const smallBush = findResource(bridge, 13, 12);
    const tree = findResource(bridge, 12, 14);

    selectVillager(bridge);
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
    // The plain re-order to the SAME bush replaces the whole chain.
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);

    run(bridge, 1200);
    expect(resourceAmount(bridge, smallBush.id)).toBe(0);
    // The tree order died with the chain; auto-rotate (same type) may take the
    // villager to the second bush, but the tree must stand untouched.
    expect(resourceAmount(bridge, tree.id)).toBe(150);
  }, 60_000);
});

describe('shift-queued attack chain', () => {
  it('kills the first militia, then the QUEUED second, unprompted', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const victims = bridge.getEconomyState().units
      .filter((unit) => unit.owner === 2 && unit.unitType === 'militia')
      .sort((a, b) => a.x - b.x);
    expect(victims).toHaveLength(2);

    const archer = bridge.getEconomyState().units.find(
      (unit) => unit.owner === 1 && unit.unitType === 'archer',
    );
    if (!archer) throw new Error('no archer');
    expect(bridge.selectUnitsByIds([archer.id])).toBe(true);
    expect(bridge.issueContextCommandAtEntity(victims[0].id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(victims[1].id, { queue: true })).toBe(true);

    run(bridge, 5000);
    // The far militia is out of auto-aggression's reach: only the queued
    // order can march the archer there. Both dead = the chain fired.
    const survivors = bridge.getEconomyState().units.filter(
      (unit) => unit.owner === 2 && unit.unitType === 'militia',
    );
    expect(survivors).toHaveLength(0);
  }, 60_000);

  it('finishes an attack before a first Shift move', () => {
    const seed = 'queued-orders-fixture';
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const units = game.getEconomyState().units;
    const actor = units.find(u => u.owner === 1 && u.unitType === 'archer')!;
    const target = units.find(u => u.owner === 2 && u.unitType === 'militia' && u.x === 26)!;
    const victim = game.world.getEntityRef(target.id)!;
    expect(game.selectEntityById(actor.id)).toBe(true);
    // The nearer Militia would draw the Archer north after arrival.
    expect(game.setSelectionStance('no-attack')).toBe(true);
    expect(game.issueContextCommandAtEntity(target.id)).toBe(true);
    expect(game.issueMoveCommand(11, 21, { queue: true })).toBe(true);
    run(game, 2);
    expect(game.getDebugSnapshot().unitPaths.find(p => p.id === actor.id)?.commandType).toBe('attack');
    const b = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    run(b, 1200);
    expect(b.world.isCurrent(victim)).toBe(false);
    expect(b.world.getComponent(actor.id, 'position')).toEqual({ x: 11, y: 21 });
  });

  it('reaches an attack-move destination before turning to a Shift waypoint', () => {
    const game = createSimulationBridge('queued-orders-fixture', { renderProjection: 'on-read' });
    const archer = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'archer')!;
    expect(game.selectEntityById(archer.id)).toBe(true);
    expect(game.issueMoveCommand(5, 17)).toBe(true);
    run(game, 140);
    expect(game.world.getComponent(archer.id, 'position')).toEqual({ x: 5, y: 17 });
    expect(game.issueAttackMoveCommand(5, 23)).toBe(true);
    expect(game.issueMoveCommand(7, 16, { queue: true })).toBe(true);
    let reached = false;
    for (let i = 0; i < 350; i++) {
      game.step(100);
      if (game.world.getComponent(archer.id, 'position')?.y === 23) reached = true;
    }
    expect(reached).toBe(true);
    expect(game.world.getComponent(archer.id, 'position')).toEqual({ x: 7, y: 16 });
  });

  it('queueing on an IDLE unit acts immediately', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const victims = bridge.getEconomyState().units
      .filter((unit) => unit.owner === 2 && unit.unitType === 'militia')
      .sort((a, b) => a.x - b.x);
    const archer = bridge.getEconomyState().units.find(
      (unit) => unit.owner === 1 && unit.unitType === 'archer',
    );
    expect(bridge.selectUnitsByIds([archer!.id])).toBe(true);
    // Shift on an idle unit is a normal order in AoE2 — no dead click.
    expect(bridge.issueContextCommandAtEntity(victims[0].id, { queue: true })).toBe(true);
    run(bridge, 1500);
    const remaining = bridge.getEconomyState().units.filter(
      (unit) => unit.owner === 2 && unit.unitType === 'militia',
    );
    expect(remaining).toHaveLength(1);
  }, 60_000);
});

describe('the chain survives a save', () => {
  it('fires the queued order after load', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const smallBush = findResource(bridge, 13, 12);
    const tree = findResource(bridge, 12, 14);
    selectVillager(bridge);
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(tree.id, { queue: true })).toBe(true);
    run(bridge, 50);

    const blob = bridge.saveGame();
    const restored = createSimulationBridge('queued-orders-fixture', { savedGame: blob });
    const restoredTree = findResource(restored, 12, 14);
    const restoredBush = findResource(restored, 13, 12);
    run(restored, 1200);
    expect(resourceAmount(restored, restoredBush.id)).toBe(0);
    expect(resourceAmount(restored, restoredTree.id)).toBeLessThan(150);
  }, 60_000);
});

describe('critic regressions (the multi-unit world)', () => {
  it('the chain fires even when a CO-GATHERER lands the depleting swing', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const smallBush = findResource(bridge, 13, 12);
    const farTree = findResource(bridge, 20, 14);
    const [first, second] = villagers(bridge);

    // The co-gatherer starts first, so it plausibly lands the last swing
    // while the chained villager is mid-walk or mid-carry.
    expect(bridge.selectUnitsByIds([second.id])).toBe(true);
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);
    run(bridge, 30);
    expect(bridge.selectUnitsByIds([first.id])).toBe(true);
    expect(bridge.issueContextCommandAtEntity(smallBush.id)).toBe(true);
    // The queued target is the FAR tree: idle auto-assign is nearest-first
    // (and type-agnostic), so nothing but a fired chain ever works it.
    expect(bridge.issueContextCommandAtEntity(farTree.id, { queue: true })).toBe(true);

    run(bridge, 2500);
    expect(resourceAmount(bridge, smallBush.id)).toBe(0);
    expect(resourceAmount(bridge, farTree.id)).toBeLessThan(150);
  }, 60_000);

  it('an AUTO-AGGRESSION engagement during attack-move does not wipe the chain', () => {
    const bridge = createSimulationBridge('queued-orders-fixture');
    const victims = bridge.getEconomyState().units
      .filter((unit) => unit.owner === 2 && unit.unitType === 'militia')
      .sort((a, b) => a.x - b.x);
    const archer = bridge.getEconomyState().units.find(
      (unit) => unit.owner === 1 && unit.unitType === 'archer',
    );
    expect(bridge.selectUnitsByIds([archer!.id])).toBe(true);
    // Attack-move PAST the near militia (the guard reaction will engage it),
    // with the far militia queued behind the sweep.
    expect(bridge.issueAttackMoveCommand(18, 19)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(victims[1].id, { queue: true })).toBe(true);

    run(bridge, 6000);
    const survivors = bridge.getEconomyState().units.filter(
      (unit) => unit.owner === 2 && unit.unitType === 'militia',
    );
    expect(survivors).toHaveLength(0);
  }, 60_000);
});

describe('Shift orders before automatic replacements', () => {
  it.each([false, true])('follows the queued move when a Farm is occupied (carrying: %s)', carrying => {
    const game = createSimulationBridge(SHARED_FARM_SEED, { renderProjection: 'on-read' });
    const { units, resources } = game.getEconomyState();
    const farmer = units.find(u => u.x === 14)!.id;
    const worker = units.find(u => u.x === 15)!.id;
    const taken = resources.find(r => r.x === 14)!.id;
    const other = resources.find(r => r.x === 16)!.id;
    const read = (b: Bridge, id: number) => b.world.getComponent<GathererComponent>(id, 'gatherer')!;
    game.selectEntityById(farmer);
    expect(game.issueContextCommandAtEntity(taken)).toBe(true);
    game.selectEntityById(worker);
    if (carrying) expect(game.issueContextCommandAtEntity(other)).toBe(true);
    const load = carrying ? 1 : 0;
    for (let i = 0; i < 150; i++) {
      game.step(100);
      if (read(game, farmer).task === 'gathering' && read(game, worker).carriedAmount === load) break;
    }
    expect(read(game, farmer)).toMatchObject({ task: 'gathering', targetResourceId: taken });
    expect(read(game, worker).carriedAmount).toBe(load);
    if (carrying) {
      // Step away from the shared work tile before giving the order.
      expect(game.issueMoveCommand(15, 14)).toBe(true);
      run(game, 30);
    }
    const bank = game.getHudState().playerResources.food;
    const food = resourceAmount(game, other);
    expect(game.issueContextCommandAtEntity(taken)).toBe(true);
    expect(game.issueMoveCommand(12, 13, { queue: true })).toBe(true);
    game.step(100);
    expect(read(game, worker)).toMatchObject({ task: 'to-resource', targetResourceId: taken });
    const saved = createSimulationBridge(SHARED_FARM_SEED, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (const b of [game, saved]) {
      run(b, 200);
      expect(b.world.getComponent(worker, 'position')).toEqual({ x: 12, y: 13 });
      expect(read(b, worker)).toMatchObject({ targetResourceId: null, task: 'idle', carriedAmount: 0 });
      expect(b.getHudState().playerResources.food - bank).toBe(load);
      expect(resourceAmount(b, other)).toBe(food);
    }
  });

  it.each(['alone', 'then move', 'full queue'])('skips a deleted target at a taken Farm (%s)', plan => {
    const game = createSimulationBridge(SHARED_FARM_SEED, { renderProjection: 'on-read' });
    const [leaving, farmer, worker] = villagers(game);
    const taken = findResource(game, 14, 16);
    const other = findResource(game, 16, 16);
    game.selectEntityById(farmer.id);
    expect(game.issueContextCommandAtEntity(taken.id)).toBe(true);
    run(game, 55);
    expect(game.world.getComponent(farmer.id, 'gatherer')).toMatchObject({ task: 'gathering' });
    game.selectEntityById(worker.id);
    expect(game.issueContextCommandAtEntity(taken.id)).toBe(true);
    for (let n = 0; n < (plan === 'full queue' ? 8 : 1); n++) {
      expect(game.issueContextCommandAtEntity(leaving.id, { queue: true })).toBe(true);
    }
    if (plan === 'then move') expect(game.issueMoveCommand(12, 13, { queue: true })).toBe(true);
    run(game, 1);
    const target = game.world.getEntityRef(leaving.id)!;
    game.selectEntityById(leaving.id);
    expect(game.deleteSelectedEntity()).toBe(true);
    run(game, 1);
    // A fresh entity can acquire the exact number the player clicked.
    const replacement = game.world.runMaintenance(() => game.world.createEntity());
    expect(replacement).toBe(leaving.id);
    expect(game.world.isCurrent(target)).toBe(false);
    if (plan === 'full queue') {
      game.selectEntityById(worker.id);
      expect(game.issueMoveCommand(12, 13, { queue: true })).toBe(true);
    }
    run(game, 184);
    if (plan !== 'alone') {
      expect(game.world.getComponent(worker.id, 'position')).toEqual({ x: 12, y: 13 });
      expect(resourceAmount(game, other.id)).toBe(other.amount);
    } else {
      expect(game.world.getComponent(worker.id, 'gatherer')).toMatchObject({ targetResourceId: other.id });
      expect(resourceAmount(game, other.id)).toBeLessThan(other.amount);
    }
  });

  it('works the tree the player picked next if the first tree is enclosed', () => {
    const game = createSimulationBridge(SHARED_PILE_SEED, { renderProjection: 'on-read' });
    const { units, resources } = game.getEconomyState();
    const worker = units.find(u => u.x === 17 && u.y === 21)!.id;
    const inside = resources.find(r => r.x === 21 && r.y === 21)!.id;
    const chosen = resources.find(r => r.x === 20 && r.y === 25)!;
    const edge = resources.find(r => r.x === 20 && r.y === 21)!;
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(inside)).toBe(true);
    expect(game.issueContextCommandAtEntity(chosen.id, { queue: true })).toBe(true);
    run(game, 220);
    expect(resourceAmount(game, chosen.id)).toBeLessThan(chosen.amount);
    expect(resourceAmount(game, edge.id)).toBe(edge.amount);
  });
});
