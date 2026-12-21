import { deepEqualWithPath, SessionRecorder, SessionReplayer, snapshotAtTick } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { CAMP_NEAREST_ANCHOR, placeCampWithVillagers, stepUntilCampComplete, villagerIdsOf } from '../simulation/postConstructionAutoGatherTestKit';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { findOwnedUnit } from './replayCommandHelpers';

type Bridge = ReturnType<typeof createSimulationBridge>;
const slot = 'aoe2.pendingHumanCommands';

function setup() {
  const bridge = createSimulationBridge('unit-repair-fixture');
  bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'villager').id]);
  return bridge;
}

function compareFoldedTick(bridge: Bridge, bundle: ReplayBundle) {
  const tick = bridge.world.tick;
  expect(bundle.snapshots.some((frame) => frame.tick === tick)).toBe(false);
  const engine = SessionReplayer.fromBundle(bundle, {
    worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
    advance: createReplayAdvance(bundle),
  });
  const live = bridge.world.serialize();
  const replay = engine.openAt(tick).serialize();
  const folded = snapshotAtTick(bundle, tick);
  expect(deepEqualWithPath(replay, live)).toEqual({ equal: true });
  expect(deepEqualWithPath(folded, live)).toEqual({ equal: true });
}

describe('folding tick diffs after parked human orders', () => {
  it('replays the walk, pickup and Shift landing without another click or checkpoint', () => {
    const bridge = createSimulationBridge('transport-fixture', { renderProjection: 'on-read' });
    const walker = findOwnedUnit(bridge, 1, 'militia').id;
    const ship = findOwnedUnit(bridge, 1, 'transport-ship').id;
    bridge.selectUnitsByIds([walker]);
    expect(bridge.issueMoveCommand(9, 14)).toBe(true);
    for (let i = 0; i < 140; i++) bridge.step(100);
    expect(findOwnedUnit(bridge, 1, 'militia')).toMatchObject({ x: 9, y: 14 });
    expect(bridge.issueContextCommandAtEntity(ship)).toBe(true);
    bridge.selectUnitsByIds([ship]);
    expect(bridge.issueContextCommand(18, 10, false, true)).toBe(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    let aboard = false;
    for (let i = 0; i < 220; i++) {
      bridge.step(100);
      if (!bridge.world.getComponent(walker, 'position')) aboard = true;
      if (aboard && bridge.world.getComponent(walker, 'position')) break;
    }
    recorder.disconnect();
    expect(aboard).toBe(true);
    expect(findOwnedUnit(bridge, 1, 'militia')).toMatchObject({ x: 18, y: 10 });
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays two placements with an intervening waypoint in the order clicked', () => {
    const bridge = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const [worker] = villagerIdsOf(bridge, 1);
    bridge.selectUnitsByIds([worker!]);
    expect(bridge.beginBuildingPlacement('house')).toBe(true);
    expect(bridge.confirmBuildingPlacement(10, 14)).toBe(true);
    expect(bridge.issueMoveCommand(5, 15, { queue: true })).toBe(true);
    expect(bridge.beginBuildingPlacement('house')).toBe(true);
    expect(bridge.confirmBuildingPlacement(13, 14, { queue: true })).toBe(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    const site = bridge.getEconomyState().buildings.find(h => h.x === 13 && h.buildingType === 'house')!;
    expect(bridge.world.getState('aoe2.queuedEntityOrders')).toMatchObject([
      [worker, [{ move: { x: 5, y: 15 } }, { target: { id: site.id }, build: true }]],
    ]);
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays shelter and automatic mining on the same tick without losing either', () => {
    const bridge = createSimulationBridge('auto-mine-camp-fixture', { renderProjection: 'on-read' });
    const crew = villagerIdsOf(bridge, 1);
    placeCampWithVillagers(bridge, crew, CAMP_NEAREST_ANCHOR);
    stepUntilCampComplete(bridge, CAMP_NEAREST_ANCHOR);
    bridge.selectUnitsByIds([crew[0]!]);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    expect(bridge.issueSeekShelter()).toBe(true);
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    expect(bridge.world.getComponent(crew[0]!, 'gatherer')?.shelter?.job).toMatchObject({
      kind: 'gather', automaticGather: true,
    });
    expect(bridge.world.getComponent(crew[1]!, 'gatherer')?.automaticGather).toBe(true);
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it.each([false, true])('Stop respects the order of commands before a tick (last move %s)', lastMove => {
    const bridge = setup();
    const id = bridge.getSelectionState().selectedEntityId!;
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    expect(bridge.issueMoveCommand(20, 8)).toBe(true);
    expect(bridge.issueMoveCommand(16, 10, { queue: true })).toBe(true);
    expect(bridge.issueStop()).toBe(true);
    if (lastMove) expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    const savedGame = bridge.saveGame();
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
    const restored = createSimulationBridge(savedGame.seed, { savedGame });
    restored.step(100);
    for (const b of [bridge, restored]) {
      const orders = b.world.getState('aoe2.unitCommands') as [number, unknown][];
      expect(new Map(orders).get(id)).toEqual(lastMove ? { type: 'move', target: { x: 12, y: 18 } } : undefined);
    }
  });

  it('replays a selected shelter call parked before the first tick', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const workers = bridge.getEconomyState().units.filter(u => u.unitType === 'villager' && u.owner === 1);
    expect(workers.length).toBeGreaterThan(2);
    expect(bridge.selectUnitsByIds(workers.slice(0, 2).map(u => u.id))).toBe(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    expect(bridge.issueSeekShelter()).toBe(true);
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    expect(workers.map(u => !!bridge.world.getComponent(u.id, 'gatherer')?.shelter))
      .toEqual(workers.map((_, index) => index < 2));
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays a paused Drop Relic at the feet of the carrier and folds the new position', () => {
    const bridge = createSimulationBridge('monk-carried-relic-fixture');
    const { units, resources } = bridge.getEconomyState();
    const monk = units.find(u => u.unitType === 'monk' && u.x === 32)!;
    const relic = resources.find(r => r.resourceType === 'relic')!;
    expect(bridge.selectUnitsByIds([monk.id])).toBe(true);
    expect(bridge.issueContextCommandAtEntity(relic.id)).toBe(true);
    bridge.step(100);
    expect(bridge.getSelectionState().dropRelic).toBe(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    expect(bridge.issueDropRelic()).toBe(true);
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    expect(bridge.getSelectionState().dropRelic).toBeUndefined();
    expect(bridge.world.getComponent(relic.id, 'position')).toMatchObject({ x: 32, y: 9 });
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays a parked portrait click without sending the other villagers out', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const home = bridge.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    expect(bridge.selectEntityById(home.id)).toBe(true);
    expect(bridge.issueAction('ring-town-bell')).toBe(true);
    for (let i = 0; i < 150; i++) bridge.step(100);
    const list = bridge.getSelectionState().garrison!;
    expect(list.occupants.length).toBeGreaterThan(1);
    const anchor = list.occupants[0]!.ref;
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    expect(bridge.issueAction('ungarrison', { owner: 1, building: list.building, anchor, units: [anchor] })).toBe(true);
    recorder.connect();
    bridge.step(100);
    recorder.disconnect();
    expect(bridge.getSelectionState().garrison!.occupants.length).toBe(list.occupants.length - 1);
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it.each(['initial', 'intermediate'])('retires a move captured in the %s checkpoint', (kind) => {
    const bridge = setup();
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    if (kind === 'intermediate') {
      recorder.connect();
      expect(bridge.setSelectionStance('no-attack')).toBe(true);
      bridge.step(100);
    }
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    if (kind === 'initial') recorder.connect();
    else recorder.takeSnapshot();
    bridge.step(100);
    recorder.disconnect();
    const bundle = recorder.toBundle() as unknown as ReplayBundle;
    const prior = snapshotAtTick(bundle, bridge.world.tick - 1);
    expect(worldStateOf({ worldSnapshot: prior })[slot]).toHaveLength(1);
    compareFoldedTick(bridge, bundle);
  });

  it.each(['manual', 'nearest'] as const)('replays a %s delivery between checkpoints', order => {
    const bridge = createSimulationBridge('shared-gathering-berry-bush-fixture', { renderProjection: 'on-read' });
    const worker = findOwnedUnit(bridge, 1, 'villager');
    const town = bridge.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    bridge.selectUnitsByIds([worker.id]);
    expect(bridge.issueContextCommand(14, 16)).toBe(true);
    for (let tick = 0; tick < 132; tick++) bridge.step(100);
    const original = bridge.getHudState().playerResources.food;
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    expect(order === 'manual'
      ? bridge.issueContextCommandAtEntity(town.id)
      : bridge.issueDropOffResources()).toBe(true);
    bridge.saveGame();
    for (let tick = 0; tick < 201; tick++) bridge.step(100);
    recorder.disconnect();
    expect(bridge.getHudState().playerResources.food).toBe(original + 2);
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays a paused gather route across the save boundary', () => {
    const bridge = createSimulationBridge('rally-gather-eligibility-fixture', { renderProjection: 'on-read' });
    expect(bridge.selectEntityAtCell(4, 4)).toBe(true);
    bridge.setPaused(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    expect(bridge.issueContextCommand(3, 9)).toBe(true);
    expect(bridge.issueContextCommand(6, 13, false, true)).toBe(true);
    bridge.saveGame();
    expect(bridge.issueContextCommand(12, 12, false, true)).toBe(true);
    bridge.setPaused(false);
    bridge.step(100);
    recorder.disconnect();
    expect(bridge.getSelectionState().rallyPoint?.via).toEqual([{ x: 3, y: 9 }, { x: 6, y: 13 }]);
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('replays a paused gather point removal without recreating the point', () => {
    const bridge = createSimulationBridge('aoe2-prototype', { renderProjection: 'on-read' });
    const town = bridge.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    bridge.selectEntityById(town.id);
    bridge.setPaused(true);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    expect(bridge.issueContextCommand(13, 13)).toBe(true);
    expect(bridge.issueAction('remove-gather-point')).toBe(true);
    bridge.saveGame();
    bridge.setPaused(false);
    bridge.step(100);
    recorder.disconnect();
    expect(bridge.getSelectionState().rallyPoint).toBeNull();
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });

  it('carries the cancellation of a monk task into the next diff even after saving', () => {
    const bridge = createSimulationBridge('redemption-buildings-fixture');
    const monk = findOwnedUnit(bridge, 1, 'monk');
    const house = bridge.getEconomyState().buildings.find((b) => b.buildingType === 'house')!;
    bridge.selectUnitsByIds([monk.id]);
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    bridge.step(100);
    expect(bridge.world.getState('aoe2.monkTasks')).toHaveLength(1);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null, terminalSnapshot: false });
    recorder.connect();
    expect(bridge.issueContextCommand(12, 19)).toBe(true);
    expect(worldStateOf(bridge.saveGame())['aoe2.monkTasks']).toEqual([]);
    bridge.step(100);
    recorder.disconnect();
    compareFoldedTick(bridge, recorder.toBundle() as unknown as ReplayBundle);
  });
});

describe('the command boundary covers the full live step', () => {
  it('cannot save, snapshot or issue an order from the first of two handlers', () => {
    const bridge = setup();
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: 1, terminalSnapshot: false });
    recorder.connect();
    const errors: unknown[] = [];
    let seen = 0;
    bridge.world.onCommandExecution(() => {
      if (++seen !== 1) return;
      for (const action of [
        () => bridge.saveGame(), () => recorder.takeSnapshot(),
        () => bridge.issueMoveCommand(18, 18), () => bridge.step(100),
      ]) {
        try { action(); } catch (error) { errors.push(error); }
      }
    });
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    expect(bridge.step(100).ticks).toBe(1);
    expect(errors.map(String)).toEqual(Array(4).fill(expect.stringMatching(/command transfer|live step/i)));
    expect(seen).toBe(2);
    expect(bridge.world.tick).toBe(1);
    expect(recorder.lastError).toBeNull();
    const bundle = recorder.toBundle();
    expect(bundle.executions).toHaveLength(2);
    expect(bundle.snapshots).toHaveLength(1);
    expect(deepEqualWithPath(bundle.snapshots[0]!.snapshot, bridge.world.serialize())).toEqual({ equal: true });
    recorder.disconnect();
  });

  it('guards each tick of a multi-tick frame while still recording every completed output', () => {
    const bridge = createSimulationBridge('auto-aggro-idle-militia-in-vision-fixture');
    bridge.selectUnitsByIds([findOwnedUnit(bridge, 1, 'militia').id]);
    const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: 1 });
    recorder.connect();
    const errors: unknown[] = [];
    bridge.world.onCommandExecution(() => {
      try { bridge.world.serialize(); } catch (error) { errors.push(error); }
    });
    expect(bridge.setSelectionStance('aggressive')).toBe(true);
    expect(bridge.step(200).ticks).toBe(2);
    expect(errors.map(String)).toEqual(Array(2).fill(expect.stringMatching(/live step/i)));
    expect(recorder.lastError).toBeNull();
    const bundle = recorder.toBundle();
    expect(bundle.executions.map((e) => e.commandType)).toEqual(['unit.stance', 'unit.attack']);
    expect(bundle.snapshots.map(({ tick }) => tick)).toEqual([1, 2]);
    recorder.disconnect();
  });

  it('a diff listener cannot advance the outer frame a second time or splice in an order', () => {
    const bridge = setup();
    const errors: unknown[] = [];
    let seen = 0;
    bridge.world.onDiff(() => {
      if (++seen !== 1) return;
      try { bridge.issueMoveCommand(20, 8); } catch (error) { errors.push(error); }
      try { bridge.step(100); } catch (error) { errors.push(error); }
    });
    expect(bridge.step(100)).toEqual({ ticks: 1, refusedBecause: null });
    expect(errors.map(String)).toEqual(Array(2).fill(expect.stringMatching(/command transfer|live step/i)));
    expect(bridge.world.tick).toBe(1);
    expect(bridge.world.getState(slot)).toEqual([]);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.step(99).ticks).toBe(0);
    expect(bridge.step(1).ticks).toBe(1);
  });
});
