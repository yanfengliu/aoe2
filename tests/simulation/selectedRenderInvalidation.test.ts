// Work154: the live RenderAdapter must equal a fresh engine projection while
// avoiding full-world rebuilds for game-owned state changed during a tick.
// The paired fixture cases originate in the uncommitted work150 investigation;
// that foreign tree is preserved. This suite keeps the engine adapter and JSON
// checks on both paths, compares exact entity order and frame contents, and
// separately counts actual projector calls. Fixture occurrence floors prevent
// an idle match from passing as coverage of a fight, conversion or construction.
// Bound: these fixed matches and paused controls do not prove every game state;
// retained late-map profiling and actual GPU views are separate acceptance.

import { isDeepStrictEqual } from 'node:util';
import { RenderAdapter, stateDigest } from 'civ-engine';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { CreateSimulationBridgeOptions } from '../../src/game/simulation/createSimulationBridgeOptions';
import * as visibilityModule from '../../src/game/simulation/bridge/visibility';
import { HUMAN_PLAYER_ID } from '../../src/game/simulation/prototypeScenario';
import { RenderStore } from '../../src/game/simulation/renderStore';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

// Every field `createProjector`'s projectEntity can write (bridge/visibility.ts).
const VIEW_FIELDS = [
  'id', 'generation', 'kind', 'layer', 'entityType', 'owner', 'x', 'y', 'elevation', 'tint', 'size',
  'footprintWidth', 'footprintHeight', 'visualVariant', 'architecture', 'selected', 'currentHp', 'maxHp',
  'buildProgress', 'contactFacing', 'attackAnimation', 'wildlifeAlive', 'berriesPerBunch', 'cropRows', 'oreCut',
  'woodPile', 'treeFall', 'haul', 'haulAmount', 'activeVerb', 'mining', 'workTarget', 'strikeTick', 'isMemory',
] as const;
const seenFields = new Set<string>();
const applyToStore = RenderStore.prototype.apply;

interface Pair {
  game: SimulationBridge;
  full: SimulationBridge;
  gameStore: RenderStore;
  fullStore: RenderStore;
}

/** The game's bridge and an on-read twin, with the render store each owns. */
function openPair(seed: string, options: CreateSimulationBridgeOptions): Pair {
  const stores: RenderStore[] = [];
  const applySpy = vi.spyOn(RenderStore.prototype, 'apply');
  applySpy.mockImplementation(function record(this: RenderStore, message) {
    if (!stores.includes(this)) stores.push(this);
    applyToStore.call(this, message);
    // This observes store identity, not message history. Retaining each full
    // reference snapshot in mock.calls makes the oracle consume gigabytes.
    applySpy.mockClear();
  });
  const game = createSimulationBridge(seed, options);
  const full = createSimulationBridge(seed, { ...options, renderProjection: 'on-read' });
  full.getRenderState();
  expect(stores, 'each bridge should own one render store').toHaveLength(2);
  return { game, full, gameStore: stores[0], fullStore: stores[1] };
}

const describeView = (view: ProjectedEntityView | undefined): string => (view ? JSON.stringify(view) : 'nothing');
/** Reads both bridges, then compares their stores; returns what differs. */
function compare(pair: Pair, when: string): string[] {
  pair.game.getRenderState();
  pair.full.getRenderState();
  const drawn = pair.gameStore.getEntities();
  const fresh = pair.fullStore.getEntities();
  for (const view of fresh) for (const key of Object.keys(view)) seenFields.add(key);
  const problems: string[] = [];
  if (pair.gameStore.getTick() !== pair.fullStore.getTick()) {
    problems.push(`${when}: store tick ${pair.gameStore.getTick()} against ${pair.fullStore.getTick()}`);
  }
  if (JSON.stringify(pair.gameStore.getFrame()) !== JSON.stringify(pair.fullStore.getFrame())) {
    problems.push(`${when}: the frames differ`);
  }
  const length = Math.max(drawn.length, fresh.length);
  for (let i = 0; i < length; i += 1) {
    if (drawn[i] && fresh[i] && isDeepStrictEqual(drawn[i], fresh[i])) continue;
    problems.push(`${when}: entity ${i} of ${fresh.length} is ${describeView(drawn[i])}, a whole projection has ${describeView(fresh[i])}`);
    break;
  }
  return problems;
}

/** Steps both bridges `ticks` ticks, comparing after every one. */
function playCompared(pair: Pair, ticks: number): { problems: string[]; changed: Map<string, number> } {
  const problems: string[] = [];
  // Out-of-band changes seen in the game's store, by kind, so each case can
  // show that the source it is about actually fired.
  const changed = new Map<string, number>();
  let previous = new Map(pair.gameStore.getEntities().map((view) => [view.id, view]));
  for (let tick = 0; tick < ticks && problems.length < 5; tick += 1) {
    pair.game.step(100);
    pair.full.step(100);
    problems.push(...compare(pair, `tick ${pair.game.world.tick}`));
    const now = new Map(pair.gameStore.getEntities().map((view) => [view.id, view]));
    for (const [id, view] of now) {
      const before = previous.get(id);
      if (!before || before.generation !== view.generation) continue;
      for (const key of ['currentHp', 'owner', 'visualVariant', 'entityType', 'selected', 'activeVerb', 'haul', 'wildlifeAlive', 'tint'] as const) {
        if (before[key] !== view[key]) changed.set(key, (changed.get(key) ?? 0) + 1);
      }
      if (view.layer === 'resource' && (before.x !== view.x || before.y !== view.y)) {
        changed.set('wildlife moved', (changed.get('wildlife moved') ?? 0) + 1);
      }
    }
    previous = now;
  }
  expect(stateDigest(pair.full.world.serialize()), 'the projection wrote to the world').toBe(stateDigest(pair.game.world.serialize()));
  return { problems, changed };
}

const allAi = { forceAiForOwners: new Set([HUMAN_PLAYER_ID]) };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the game\'s render projection', () => {
  it('equals a whole projection through a fight: hits, shots, burning buildings and garrisons', () => {
    const { problems, changed } = playCompared(openPair('ai-garrisoned-defender-fixture', allAi), 1000);
    expect(problems).toEqual([]);
    expect(changed.get('currentHp') ?? 0, 'no hit point changed, so the fight never happened').toBeGreaterThan(200);
  }, 120_000);

  it('equals a whole projection through an opening: herding, hunting, building and the computer\'s selections', () => {
    const pair = openPair('aoe2-prototype', { ...allAi, victory: 'conquest-only' });
    const { problems, changed } = playCompared(pair, 1000);
    const workers = pair.gameStore.getEntities().filter(e => e.entityType === 'villager' && e.activeVerb);
    const other = workers.filter(e => e.owner !== HUMAN_PLAYER_ID);
    expect(other.length).toBeGreaterThan(0);
    expect(other.every(e => !e.workTarget && !e.mining && e.haulAmount === undefined)).toBe(true);
    expect(workers.some(e => e.owner === HUMAN_PLAYER_ID && e.workTarget)).toBe(true);
    expect(problems).toEqual([]);
    expect(changed.get('haul') ?? 0, 'no local cargo was picked up or delivered').toBeGreaterThan(0);
    expect(changed.get('activeVerb') ?? 0, 'no villager started or stopped work').toBeGreaterThan(10);
    expect(changed.get('visualVariant') ?? 0, 'no construction finished').toBeGreaterThan(0);
  }, 120_000);

  it.each(['gold-mine', 'stone-mine', 'tree'] as const)('projects all stages as unselected workers gather a %s', kind => {
    const field = kind === 'tree' ? 'woodPile' : 'oreCut';
    const seed = 'shared-gathering-' + kind + '-fixture';
    const pair = openPair(seed, {});
    const deposit = pair.game.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
    expect(deposit.amount).toBe(kind === 'tree' ? 100 : 160);
    for (const bridge of [pair.game, pair.full]) {
      const crew = bridge.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager');
      expect(bridge.selectUnitsByIds(crew.map(u => u.id))).toBe(true);
      expect(bridge.issueContextCommandAtEntity(deposit.id)).toBe(true);
      bridge.clearSelection();
    }
    const cuts = new Set<number>();
    let strokes = 0;
    let exhausted = false;
    for (let tick = 0; tick <= 900; tick++) {
      if (tick) {
        pair.game.step(100);
        pair.full.step(100);
      }
      if (tick % 20 && (kind !== 'tree' || tick > 120)) continue;
      expect(compare(pair, kind + ' harvest ' + tick)).toEqual([]);
      const views = pair.game.getRenderState().entities;
      for (const worker of views) {
        if (worker.haulAmount !== undefined) {
          expect(worker.owner).toBe(HUMAN_PLAYER_ID);
          expect(['gold', 'stone']).toContain(worker.haul);
          expect(worker.haulAmount).toBeGreaterThan(0);
        }
        if (!worker.mining) continue;
        expect(worker.owner).toBe(HUMAN_PLAYER_ID);
        expect(worker.workTarget?.id).toBe(deposit.id);
        expect(worker.mining.tick).toBe(tick);
        expect(worker.mining.cycle).toBe(kind === 'gold-mine' ? 26 : 28);
        strokes++;
      }
      expect(views.filter(v => v.id !== deposit.id && v[field])).toHaveLength(0);
      const node = views.find(v => v.id === deposit.id);
      const amount = pair.game.getEconomyState().resources.find(r => r.id === deposit.id)?.amount;
      if (!amount) {
        expect(node).toBeUndefined();
        exhausted = true;
        break;
      }
      const stage = kind === 'tree'
        ? (!node?.treeFall ? 0 : amount > 25 ? 3 : 1)
        : (amount > 120 ? 0 : amount > 80 ? 1 : amount > 40 ? 2 : 3);
      expect(node?.entityType).toBe(kind);
      expect(node![field] ?? 0).toBe(stage);
      if (stage && !cuts.has(stage)) {
        const loaded = createSimulationBridge(seed, { savedGame: pair.game.saveGame() });
        expect(loaded.getRenderState().entities.find(v => v.id === deposit.id)?.[field]).toBe(stage);
      }
      cuts.add(stage);
    }
    expect(strokes > 0).toBe(kind !== 'tree');
    expect([...cuts]).toEqual(kind === 'tree' ? [0, 3, 1] : [0, 1, 2, 3]);
    expect(exhausted).toBe(true);
  }, 90_000);

  it('refreshes an unselected bush at both harvest thresholds', () => {
    const pair = openPair('aoe2-prototype', {});
    const bush = pair.game.getEconomyState().resources.find(r => r.baseOwner === 1 && r.resourceType === 'berry-bush')!;
    for (const bridge of [pair.game, pair.full]) {
      expect(bridge.selectOwnedUnitsByTypeInRect('villager', 0, 0, 39, 39)).toBe(true);
      expect(bridge.issueContextCommand(bush.x, bush.y)).toBe(true);
      bridge.clearSelection();
    }
    const stages = new Set<number>();
    for (let tick = 0; tick <= 1150; tick++) {
      if (tick > 0) {
        pair.game.step(100);
        pair.full.step(100);
      }
      if (tick % 25 !== 0) continue;
      expect(compare(pair, 'harvest ' + tick)).toEqual([]);
      const entities = pair.game.getRenderState().entities;
      const plant = entities.find(e => e.id === bush.id)!;
      expect(plant.selected).toBe(false);
      stages.add(plant.berriesPerBunch ?? 3);
    }
    expect([...stages]).toEqual([3, 2, 1]);
  }, 60_000);

  it('equals a whole projection while monks heal and convert', () => {
    const heal = playCompared(openPair('ai-monk-heal-fixture', allAi), 600);
    // monk-convert-fixture: player 1's Monk beside player 2's Militia, told to
    // convert it between ticks, as heresy.test.ts does.
    const pair = openPair('monk-convert-fixture', {});
    const units = pair.game.getEconomyState().units;
    const monk = units.find((unit) => unit.owner === 1 && unit.unitType === 'monk')!;
    const militia = units.find((unit) => unit.owner === 2 && unit.unitType === 'militia')!;
    for (const bridge of [pair.game, pair.full]) {
      expect(bridge.selectEntityById(monk.id)).toBe(true);
      expect(bridge.issueContextCommandAtEntity(militia.id)).toBe(true);
    }
    const ordered = compare(pair, 'the conversion ordered');
    const convert = playCompared(pair, 200);
    expect([...heal.problems, ...ordered, ...convert.problems]).toEqual([]);
    expect(heal.changed.get('currentHp') ?? 0, 'no monk healed').toBeGreaterThan(0);
    expect(convert.changed.get('owner') ?? 0, 'no unit was converted').toBeGreaterThan(0);
  }, 120_000);

  it('equals a whole projection while deer flee and a boar fights its hunters', () => {
    const deer = playCompared(openPair('deer-flee-fixture', allAi), 400);
    const boar = playCompared(openPair('boar-hunt-fixture', allAi), 400);
    expect([...deer.problems, ...boar.problems]).toEqual([]);
    expect(deer.changed.get('wildlife moved') ?? 0, 'no deer fled').toBeGreaterThan(0);
    expect(boar.changed.get('currentHp') ?? 0, 'nobody hit the boar').toBeGreaterThan(0);
  }, 120_000);

  it('keeps the rendered hit points current while a wounded Berserk regenerates', () => {
    const boot = createSimulationBridge('unit-showcase-fixture');
    const berserk = boot.getEconomyState().units.find(unit => unit.unitType === 'berserk')!;
    expect(berserk).toBeDefined();
    const save = boot.saveGame();
    const combat = worldStateOf(save)['aoe2.combatStates'] as Array<[number, { currentHp: number; maxHp: number }]>;
    const health = combat.find(([id]) => id === berserk.id)![1];
    health.currentHp = 10;
    const pair = openPair('unit-showcase-fixture', { savedGame: save });
    const { problems, changed } = playCompared(pair, 60);
    expect(problems).toEqual([]);
    expect(changed.get('currentHp') ?? 0, 'regeneration never changed a visible hit point').toBeGreaterThan(10);
    expect(pair.gameStore.getEntities().find(view => view.id === berserk.id)!.currentHp).toBeGreaterThan(11);
  });

  it('shows a repaired building crossing the damage threshold in the same tick as a full projection', () => {
    const boot = createSimulationBridge('repair-fixture');
    const economy = boot.getEconomyState();
    const house = economy.buildings.find(building => building.owner === 1 && building.buildingType === 'house')!;
    const villager = economy.units.find(unit => unit.owner === 1 && unit.unitType === 'villager')!;
    const save = boot.saveGame();
    const healths = worldStateOf(save)['aoe2.buildingHealthStates'] as Array<[number, { currentHp: number; maxHp: number }]>;
    const health = healths.find(([id]) => id === house.id)![1];
    health.currentHp = health.maxHp * 0.4 - 1;
    const pair = openPair('repair-fixture', { savedGame: save });
    expect(playCompared(pair, 2).problems).toEqual([]);
    expect(pair.gameStore.getEntities().find(view => view.id === house.id)!.visualVariant).toBe('damaged');
    for (const bridge of [pair.game, pair.full]) {
      expect(bridge.selectEntityById(villager.id)).toBe(true);
      expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    }
    const { problems, changed } = playCompared(pair, 215);
    expect(problems).toEqual([]);
    expect(changed.get('currentHp') ?? 0, 'the villager never repaired').toBeGreaterThan(0);
    expect(changed.get('visualVariant') ?? 0, 'the building never crossed its damage threshold').toBeGreaterThan(0);
    expect(pair.gameStore.getEntities().find(view => view.id === house.id)!.visualVariant).toBe('complete');
    expect(pair.gameStore.getEntities().find(view => view.id === villager.id)!.activeVerb).toBeUndefined();
  });

  it('refreshes the worker and the moving repair target through the last hit point', () => {
    const pair = openPair('unit-repair-fixture', {});
    const { units } = pair.game.getEconomyState();
    const worker = units.find(u => u.unitType === 'villager')!;
    const target = units.find(u => u.unitType === 'battering-ram' && u.x === 14)!;
    for (const bridge of [pair.game, pair.full]) {
      expect(bridge.selectEntityById(worker.id)).toBe(true);
      expect(bridge.issueContextCommandAtEntity(target.id)).toBe(true);
    }
    const { problems, changed } = playCompared(pair, 325);
    expect(problems).toEqual([]);
    expect(changed.get('currentHp') ?? 0).toBeGreaterThan(100);
    const shown = pair.gameStore.getEntities();
    const repaired = shown.find(e => e.id === target.id)!;
    expect(repaired.currentHp).toBe(repaired.maxHp);
    expect(shown.find(e => e.id === worker.id)!.workTarget).toBeUndefined();
  }, 60_000);

  it('updates maximum hit points when Loom completes without a component health write', () => {
    const pair = openPair('loom-fixture', {});
    const economy = pair.game.getEconomyState();
    const town = economy.buildings.find(building => building.owner === 1 && building.buildingType === 'town-center')!;
    const villager = economy.units.find(unit => unit.owner === 1 && unit.unitType === 'villager')!;
    expect(pair.gameStore.getEntities().find(view => view.id === villager.id)!.maxHp).toBe(25);
    for (const bridge of [pair.game, pair.full]) {
      expect(bridge.selectEntityById(town.id)).toBe(true);
      expect(bridge.queueResearch('loom')).toBe(true);
    }
    const { problems, changed } = playCompared(pair, 600);
    expect(problems).toEqual([]);
    expect(changed.get('currentHp') ?? 0, 'the technology never changed hit points').toBeGreaterThan(0);
    expect(pair.gameStore.getEntities().find(view => view.id === villager.id)!.maxHp).toBe(40);
  }, 60_000);

  it('equals a whole projection after each click between ticks of a paused match', () => {
    const pair = openPair('aoe2-prototype', {});
    const both = (act: (bridge: SimulationBridge) => unknown) => {
      act(pair.game);
      act(pair.full);
    };
    for (let tick = 0; tick < 40; tick += 1) both((bridge) => bridge.step(100));
    both((bridge) => bridge.setPaused(true));
    const problems = [...compare(pair, 'paused')];
    const villager = pair.game.getEconomyState().units.find((unit) => unit.owner === HUMAN_PLAYER_ID && unit.unitType === 'villager')!;
    const tree = pair.game.getRenderState().entities.find((view) => view.entityType === 'tree')!;
    // An open house site near the villager, found on the game's bridge
    // through the placement preview (read-only), then placed on both.
    const findSite = (): { x: number; y: number } => {
      const ring = Array.from({ length: 121 }, (_, i) => ({ x: Math.round(villager.x) + (i % 11) - 5, y: Math.round(villager.y) + Math.floor(i / 11) - 5 }));
      const site = ring.find((cell) => pair.game.getPlacementPreview(cell.x, cell.y)?.isValid === true);
      expect(site, 'no open site for a house near the villager').toBeDefined();
      return site!;
    };
    let site = { x: -1, y: -1 };
    const steps: Array<[string, (bridge: SimulationBridge) => boolean]> = [
      ['a tree selected', (bridge) => bridge.selectEntityById(tree.id)],
      ['a box selected', (bridge) => bridge.selectUnitsInBox(0, 0, 20, 20)],
      ['a villager selected', (bridge) => bridge.selectEntityById(villager.id)],
      ['a house begun', (bridge) => bridge.beginBuildingPlacement('house')],
      ['a house placed', (bridge) => {
        if (bridge === pair.game) site = findSite();
        return bridge.confirmBuildingPlacement(site.x, site.y);
      }],
      ['the selection cleared', (bridge) => { bridge.clearSelection(); return true; }],
    ];
    for (const [what, act] of steps) {
      expect([act(pair.game), act(pair.full)], `${what} did nothing`).toEqual([true, true]);
      problems.push(...compare(pair, what));
    }
    expect(problems).toEqual([]);
    both((bridge) => bridge.setPaused(false));
    const after = playCompared(pair, 50);
    expect(after.problems).toEqual([]);
    const drawn = pair.game.getRenderState().entities;
    expect(drawn.some((view) => view.entityType === 'house' && view.owner === HUMAN_PLAYER_ID), 'the house placed while paused was never drawn').toBe(true);
  }, 60_000);

  it('lists two entities on one spot in id order however the store came to hold them', () => {
    // A store kept by diffs holds entities in the order they arrived; a
    // whole-world snapshot inserts them in id order. Ties must not tell the two apart.
    const view = (id: number): ProjectedEntityView => ({
      id, generation: 0, kind: 'unit', layer: 'unit', entityType: 'villager', owner: 1, x: 4, y: 4, elevation: 0,
      tint: 0, size: 1, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default', selected: false,
      currentHp: 25, maxHp: 25, isMemory: false,
    } as ProjectedEntityView);
    const kept = new RenderStore();
    kept.apply({ type: 'renderSnapshot', data: { render: { tick: 1, entities: [{ ref: { id: 9, generation: 0 }, view: view(9) }], frame: null }, debug: null } });
    kept.apply({ type: 'renderTick', data: { render: { tick: 2, created: [{ ref: { id: 3, generation: 0 }, view: view(3) }], updated: [], destroyed: [], frame: null }, debug: null } });
    const fresh = new RenderStore();
    fresh.apply({ type: 'renderSnapshot', data: { render: { tick: 2, entities: [3, 9].map((id) => ({ ref: { id, generation: 0 }, view: view(id) })), frame: null }, debug: null } });
    expect(kept.getEntities().map((entity) => entity.id)).toEqual(fresh.getEntities().map((entity) => entity.id));
    expect(fresh.getEntities().map((entity) => entity.id)).toEqual([3, 9]);
  });

  it('keeps the strike, fall and settled animal in step with a full projection', () => {
    const pair = openPair('shared-gathering-sheep-fixture', {});
    for (const game of [pair.game, pair.full]) {
      const villager = game.getEconomyState().units.find(u => u.unitType === 'villager' && u.owner === 1)!;
      game.selectUnitsByIds([villager.id]);
      expect(game.issueContextCommand(14, 16)).toBe(true);
    }
    expect(playCompared(pair, 84).problems).toEqual([]);
    expect(pair.gameStore.getEntities().find(e => e.entityType === 'sheep')).toMatchObject({ wildlifeAlive: false });
  });

  it('checks cut rows on a farm before the first tick', () => {
    const pair = openPair('rally-gather-eligibility-fixture', {});
    expect(compare(pair, 'initial farm')).toEqual([]);
    const farm = pair.gameStore.getEntities().find(e => e.entityType === 'farm' && e.x === 8 && e.y === 12);
    expect(farm?.cropRows).toBe(4);
  });

  it('checks the local ram’s heading between strikes against a visible house', () => {
    const pair = openPair('ram-vs-building-fixture', {});
    for (const bridge of [pair.game, pair.full]) {
      const { units, buildings } = bridge.getEconomyState();
      const ram = units.find(u => u.owner === 1 && u.unitType === 'battering-ram')!;
      const house = buildings.find(b => b.owner === 2 && b.buildingType === 'house')!;
      expect(bridge.selectEntityById(ram.id)).toBe(true);
      expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    }
    expect(playCompared(pair, 3).problems).toEqual([]);
    const ram = pair.gameStore.getEntities().find(e => e.entityType === 'battering-ram');
    expect(ram?.contactFacing?.[0]).toBeGreaterThan(0);
  });

  it('checked every field the projector writes for its JSON shape', () => {
    expectTypeOf<(typeof VIEW_FIELDS)[number]>().toEqualTypeOf<keyof ProjectedEntityView>();
    // The reference adapter ran civ-engine's assertJsonCompatible over each of
    // these on every comparison above; a field never seen was never checked.
    expect([...seenFields].sort()).toEqual([...VIEW_FIELDS].sort());
  });

  it('leaves untouched terrain and static resources unprojected during state-changing ticks', () => {
    const projected: number[] = [];
    const original = visibilityModule.createProjector;
    vi.spyOn(visibilityModule, 'createProjector').mockImplementation((...args) => {
      const projector = original(...args);
      const observed: ReturnType<typeof original> = {
        ...projector,
        projectEntity(ref, world, change) {
          projected.push(ref.id);
          return projector.projectEntity(ref, world, change);
        },
      };
      return observed;
    });
    const snapshots = vi.spyOn(RenderAdapter.prototype as unknown as { buildSnapshot(): unknown }, 'buildSnapshot');
    const game = createSimulationBridge('ai-garrisoned-defender-fixture', allAi);
    // Consume bootstrap state before measuring ticks. Between-tick and paused
    // input deliberately retain the immediate snapshot fallback in this phase.
    game.getRenderState();
    const staticIds = new Set(game.getRenderState().entities
      .filter((view) => view.layer === 'terrain'
        || ['tree', 'berry-bush', 'gold-mine', 'stone-mine'].includes(view.entityType))
      .map((view) => view.id));
    expect(staticIds.size).toBeGreaterThan(2000);
    snapshots.mockClear();
    let touched = new Set<number>();
    game.world.onDiff((diff) => {
      touched = new Set([...diff.entities.created, ...diff.entities.destroyed]);
      for (const changes of Object.values(diff.components)) {
        for (const [id] of changes.set) touched.add(id);
        for (const id of changes.removed) touched.add(id);
      }
    });
    const strays: string[] = [];
    let externalTicks = 0;
    for (let tick = 0; tick < 600; tick += 1) {
      projected.length = 0;
      game.step(100);
      if (projected.some((id) => !touched.has(id) && !staticIds.has(id))) externalTicks += 1;
      for (const id of projected) {
        if (staticIds.has(id) && !touched.has(id)) strays.push(`${game.world.tick}:${id}`);
      }
    }
    expect(externalTicks, 'no externally changed entity was projected').toBeGreaterThan(10);
    expect(strays.slice(0, 5), 'unchanged static entities were projected').toEqual([]);
    expect(snapshots, 'a tick forced another full-world projection').not.toHaveBeenCalled();
  }, 60_000);
});
