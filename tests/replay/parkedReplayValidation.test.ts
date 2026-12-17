import { SessionRecorder, SessionReplayer } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createReplayController, type ReplayBundle } from '../../src/game/replay/ReplayController';
import { createReplayAdvance } from '../../src/game/replay/createReplayAdvance';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { worldStateOf } from '../simulation/saveBlobTestUtils';
import { findOwnedUnit } from './replayCommandHelpers';

const slot = 'aoe2.pendingHumanCommands';
const strict = { checkTickDiffs: true, checkSubmissions: true };

function player(bundle: ReplayBundle) {
  return SessionReplayer.fromBundle(bundle, {
    worldFactory: (snapshot) => createReplayWorldOnly(snapshot), skipRegistrationCheck: true,
    advance: createReplayAdvance(bundle),
  });
}

function source(startWithMove: boolean) {
  const bridge = createSimulationBridge('unit-repair-fixture');
  const unitId = findOwnedUnit(bridge, 1, 'villager').id;
  bridge.selectUnitsByIds([unitId]);
  const move = () => expect(bridge.issueMoveCommand(12, 18)).toBe(true);
  const stance = () => expect(bridge.setSelectionStance('no-attack')).toBe(true);

  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
  if (startWithMove) move();
  recorder.connect();
  if (!startWithMove) stance();
  bridge.step(100);
  if (startWithMove) stance();
  else {
    move();
    recorder.takeSnapshot();
  }
  bridge.step(100);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  return { bundle, unitId, sequence: bundle.commands[0]!.sequence };
}

describe('counterfactual continuation from an admitted move', () => {
  it.each(['drop', 'replace'])('reopens the engine fork after a %s at a parked initial checkpoint', (choice) => {
    const { bundle, unitId, sequence } = source(true);
    const fork = player(bundle).forkAt(0);
    const target = { x: 15, y: 6 };
    const result = choice === 'drop'
      ? fork.drop(sequence).run({ untilTick: 2 })
      : fork.replace(sequence, { type: 'unit.move', data: { unitId, target } })
        .run({ untilTick: 2, sourceLabel: 'different destination' });
    const replay = player(result.bundle as unknown as ReplayBundle);
    const after = replay.openAt(1);
    expect(after.getState(slot)).toEqual([]);
    expect(after.getState('aoe2.unitCommands') ?? []).toEqual(
      choice === 'drop' ? [] : [[unitId, { type: 'move', target }]],
    );
    expect(replay.selfCheck(strict)).toMatchObject({ ok: true, checkedSegments: 1 });
    expect(player(bundle).selfCheck(strict).ok).toBe(true);
  });

  it('reopens a fork that dropped its sole payload without inventing a submission', () => {
    const { bundle, sequence } = source(true);
    const { bundle: dropped } = player(bundle).forkAt(0).drop(sequence).run({ untilTick: 1 });
    expect(dropped.commands).toEqual([]);
    expect(dropped.executions).toEqual([]);
    const replay = player(dropped as unknown as ReplayBundle);
    expect(replay.openAt(0).getState(slot)).toHaveLength(1);
    // The engine refuses forward playback with no recorded payloads.
    expect(() => replay.openAt(1)).toThrow(/no command payloads/i);
    const last = dropped.snapshots[0]!.snapshot;
    expect(worldStateOf({ worldSnapshot: last })[slot]).toEqual([]);
  });

  it('submits a future move once and records its rejection if the fork deleted the actor', () => {
    const { bundle, unitId, sequence } = source(false);
    const { bundle: fork } = player(bundle).forkAt(0)
      .replace(sequence, { type: 'entity.delete', data: { entityId: unitId, requestedBy: 1 } })
      .run({ untilTick: 2 });
    expect(fork.commands).toMatchObject([
      { type: 'entity.delete', result: { accepted: true } },
      { type: 'unit.move', submissionTick: 1, result: { accepted: false, code: 'unit_not_found' } },
    ]);
    expect(fork.executions.map((entry) => entry.commandType)).toEqual(['entity.delete']);
    const replay = player(fork as unknown as ReplayBundle);
    const actor = replay.openAt(0).getEntityRef(unitId)!;
    expect(replay.openAt(1).isCurrent(actor)).toBe(false);
    expect(replay.selfCheck(strict)).toMatchObject({ ok: true, checkedSegments: 1 });
    expect(player(bundle).selfCheck(strict)).toMatchObject({ ok: true, checkedSegments: 2 });
  });

  it('still verifies the recorded prefix in synthetic live-world recordings', () => {
    const { bundle } = source(true);
    bundle.metadata.sourceKind = 'synthetic';
    bundle.metadata.sourceLabel = 'counterfactual-fork-of-other@0';
    bundle.commands.shift();
    expect(() => createReplayAdvance(bundle)).toThrow(/submission.*tick 0/i);
  });
});

function terminal(advance = true) {
  const bridge = createSimulationBridge('auto-aggro-idle-militia-in-vision-fixture');
  const id = findOwnedUnit(bridge, 1, 'militia').id;
  const opponent = findOwnedUnit(bridge, 2, 'spearman').id;
  bridge.selectUnitsByIds([id]);
  const recorder = new SessionRecorder({ world: bridge.world, snapshotInterval: null });
  recorder.connect();
  if (advance) {
    expect(bridge.setSelectionStance('aggressive')).toBe(true);
    bridge.step(100);
  }
  bridge.setPaused(true);
  expect(bridge.issueMoveCommand(12, 19)).toBe(true);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as ReplayBundle;
  const snapshot = advance ? bundle.snapshots[0]!.snapshot : bundle.initialSnapshot;
  const orders = worldStateOf({ worldSnapshot: snapshot })[slot] as unknown[];
  let current = bridge;
  const controller = createReplayController({
    isLivePaused: () => true,
    bridgeCell: { current: () => current, replace: (next) => { current = next; } },
  });
  return { bridge, bundle, controller, current: () => current, orders, id, opponent };
}

describe('ownership when restoring initial parked commands', () => {
  it('rejects an enemy move in a no-step recording before replay can expose a resumable save', () => {
    const { bridge, bundle, controller, current, orders, opponent } = terminal(false);
    expect(bundle.commands).toEqual([]);
    expect(bundle.metadata).toMatchObject({ startTick: 0, endTick: 0 });
    (orders[0] as { data: { unitId: number } }).data.unitId = opponent;
    expect(() => controller.enterReplay(bundle)).toThrow(/admission.*tick 0.*actor/i);
    expect(controller.mode).toBe('live');
    expect(current()).toBe(bridge);
    expect(() => player(bundle).openAt(0)).toThrow(/admission.*tick 0.*actor/i);
    expect(() => player(bundle).selfCheck()).toThrow(/admission.*tick 0.*actor/i);
  });

  it('rejects present foreign actors in ordinary saves, including mixed groups and extra builders', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    const { buildings, resources } = bridge.getEconomyState();
    const own = findOwnedUnit(bridge, 1, 'villager').id;
    const enemy = findOwnedUnit(bridge, 2, 'villager').id;
    const building = buildings.find((b) => b.owner === 2)!.id;
    const sheep = resources.find((r) => r.resourceType === 'sheep' && r.owner === 2)!.id;
    const target = { x: 12, y: 19 };
    const save = bridge.saveGame();
    for (const order of [
      { type: 'unit.move', data: { unitId: enemy, target } },
      { type: 'unit.stance', data: { unitIds: [own, enemy], stance: 'aggressive' } },
      { type: 'entity.delete', data: { entityId: enemy, requestedBy: 1 } },
      { type: 'entity.delete', data: { entityId: building, requestedBy: 1 } },
      { type: 'building.setRallyPoint', data: { buildingId: building, target } },
      { type: 'building.placeConfirm', data: { builderId: own, buildingType: 'house', position: target, additionalBuilderIds: [enemy] } },
      { type: 'sheep.move', data: { sheepId: sheep, target } },
    ]) {
      worldStateOf(save)[slot] = [order];
      expect(() => createSimulationBridge(undefined, { savedGame: save }), order.type)
        .toThrow(/admission.*tick 0.*actor/i);
    }
  });

  it('keeps a missing actor for one real rejection when resuming the initial frame', () => {
    const { bundle, controller, current, orders } = terminal(false);
    (orders[0] as { data: { unitId: number } }).data.unitId = 99999;
    controller.enterReplay(bundle);
    const restored = createSimulationBridge(undefined, { savedGame: current().saveGame() });
    controller.exitReplay();
    const results: string[] = [];
    restored.world.onCommandResult((result) => {
      if (result.commandType === 'unit.move') results.push(result.code);
    });
    restored.step(200);
    expect(results).toEqual(['unit_not_found']);
    expect(restored.world.getState(slot)).toEqual([]);
  });

  it('allows a foreign conversion target and then accepts the newly controlled actor', () => {
    const bridge = createSimulationBridge('monk-convert-fixture', { renderProjection: 'on-read' });
    const monk = findOwnedUnit(bridge, 1, 'monk').id;
    const target = findOwnedUnit(bridge, 2, 'militia').id;
    bridge.selectUnitsByIds([monk]);
    expect(bridge.issueContextCommandAtEntity(target)).toBe(true);
    const game = createSimulationBridge(undefined, { savedGame: bridge.saveGame(), renderProjection: 'on-read' });
    const actor = game.world.getEntityRef(target)!;
    game.step(5000);
    expect(game.world.isCurrent(actor)).toBe(true);
    expect(game.world.getComponent(actor.id, 'unit')?.owner).toBe(1);
    game.selectUnitsByIds([actor.id]);
    expect(game.issueMoveCommand(12, 19)).toBe(true);
    const resumed = createSimulationBridge(undefined, { savedGame: game.saveGame() });
    resumed.step(100);
    expect(resumed.world.getState('aoe2.unitCommands')).toContainEqual(
      [actor.id, { type: 'move', target: { x: 12, y: 19 } }],
    );
  });
});

describe('consistent admission before opening a parked terminal checkpoint', () => {
  it.each(['missing', 'enemy', 'mixed group', 'enemy building'])('refuses invalid actors before opening either replay entry point (%s)', (kind) => {
    const { bridge, bundle, controller, current, orders, id, opponent } = terminal();
    const enemyBuilding = bridge.getEconomyState().buildings.find((b) => b.owner === 2)!;
    const target = { x: 12, y: 19 };
    if (kind === 'enemy building') {
      orders[0] = { type: 'building.setRallyPoint', data: { buildingId: enemyBuilding.id, target } };
    } else if (kind === 'mixed group') {
      orders[0] = { type: 'unit.stance', data: { unitIds: [id, opponent], stance: 'aggressive' } };
    } else {
      orders[0] = { type: 'unit.move', data: { unitId: kind === 'missing' ? 99999 : opponent, target } };
    }
    for (const at of [0, 1]) {
      expect(() => controller.enterReplay(bundle, at)).toThrow(/admission.*tick 1/i);
      expect(controller.mode).toBe('live');
      expect(current()).toBe(bridge);
      expect(controller.currentTick).toBe(bridge.world.tick);
    }
    expect(() => player(bundle).openAt(1)).toThrow(/admission.*tick 1/i);
    expect(() => player(bundle).selfCheck()).toThrow(/admission.*tick 1/i);
  });
});
