import { describe, expect, it, vi } from 'vitest';
import { deepEqualWithPath, SessionRecorder } from 'civ-engine';

import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { PendingCommand } from '../../src/game/simulation/dispatcher';
import type { SaveBlob } from '../../src/game/simulation/saveSchema';
import { findOwnedUnit } from '../replay/replayCommandHelpers';
import { asSchema2Blob, legacySchema1FromBridge, worldStateOf } from './saveBlobTestUtils';

const SLOT = 'aoe2.pendingHumanCommands';

function boot() {
  const bridge = createSimulationBridge('unit-repair-fixture');
  const unit = findOwnedUnit(bridge, 1, 'villager');
  expect(bridge.selectUnitsByIds([unit.id])).toBe(true);
  bridge.setPaused(true);
  return { bridge, unit };
}

function load(blob: SaveBlob): SimulationBridge {
  return createSimulationBridge('ignored', { savedGame: JSON.parse(JSON.stringify(blob)) as SaveBlob });
}

function submissions(bridge: SimulationBridge) {
  const seen: Array<[string, boolean, number]> = [];
  bridge.world.onCommandResult((r) => { seen.push([r.commandType, r.accepted, r.tick]); });
  return seen;
}

describe('admitted human orders between simulation ticks', () => {
  it('a paused move survives repeated saves without executing early, duplicating or losing a waypoint', () => {
    const { bridge, unit } = boot();
    const seen = submissions(bridge);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    expect(bridge.step(5000)).toEqual({ ticks: 0, refusedBecause: 'paused' });
    const saved = bridge.saveGame();
    const again = load(saved);
    again.setPaused(true);
    const third = load(again.saveGame());
    expect(third.step(99)).toEqual({ ticks: 0, refusedBecause: null });
    expect(third.world.tick).toBe(0);
    expect(saved.schema).toBe(3);
    expect(seen).toEqual([]);
    const expected = [
      { type: 'unit.move', data: { unitId: unit.id, target: { x: 12, y: 18 } } },
      { type: 'unit.move', data: { unitId: unit.id, target: { x: 20, y: 8 }, queue: true } },
    ];
    expect(worldStateOf(saved)[SLOT]).toEqual(expected);
    expect(third.world.getState(SLOT)).toEqual(expected);
    expect(worldStateOf(saved)['aoe2.pendingCommands']).toEqual([]);
    const replayed = submissions(third);
    bridge.setPaused(false);
    bridge.step(100);
    third.step(1);
    const expectedOrder = [['unit.move', true, 0], ['unit.move', true, 0]];
    expect(seen.filter(([type]) => type === 'unit.move')).toEqual(expectedOrder);
    expect(replayed).toEqual(seen);
    expect(third.world.getState(SLOT)).toEqual([]);
    const commands = third.world.getState('aoe2.unitCommands') as [number, unknown][];
    expect(new Map(commands).get(unit.id)).toMatchObject({
      target: { x: 12, y: 18 }, queuedTargets: [{ x: 20, y: 8 }],
    });
    bridge.step(1900);
    third.step(1900);
    expect(findOwnedUnit(third, 1, 'villager')).toEqual(findOwnedUnit(bridge, 1, 'villager'));
    expect(findOwnedUnit(third, 1, 'villager').y).not.toBe(unit.y);
    expect(deepEqualWithPath(third.world.serialize(), bridge.world.serialize())).toEqual({ equal: true });
    expect(replayed.filter(([type]) => type === 'unit.move')).toHaveLength(2);
    expect(worldStateOf(saved)[SLOT]).toEqual(expected);
  });

  it('isolates inputs and snapshots in both directions', () => {
    const { bridge, unit } = boot();
    bridge.issueMoveCommand(12, 18);
    const save = bridge.saveGame();
    const restored = createSimulationBridge(undefined, { savedGame: save });
    const saved = worldStateOf(save)[SLOT] as Array<{ data: { target: { y: number } } }>;
    saved[0]!.data.target.y = 6;
    saved.length = 0;
    for (const game of [bridge, restored]) {
      game.setPaused(false);
      game.step(100);
      const commands = game.world.getState('aoe2.unitCommands') as [number, unknown][];
      expect(new Map(commands).get(unit.id)).toMatchObject({ target: { x: 12, y: 18 } });
    }
  });

  it('human commands remain FIFO and precede AI even after system intentions are evicted', () => {
    const { bridge, unit } = boot();
    const competing: PendingCommand[] = [
      { type: 'unit.autoGather', data: { unitId: unit.id, resourceId: 8, campBuildingId: 2 } },
      { type: 'unit.attack', data: { unitId: unit.id, targetEntityId: 2, targetEntityKind: 'unit', auto: true } },
    ];
    const other: PendingCommand = { type: 'queue.train', data: { buildingId: 99999, unitType: 'villager' } };
    bridge.pendingCommands.push(...competing, other);
    expect(bridge.issueMoveCommand(3.1, 12)).toBe(false);
    expect(bridge.pendingCommands).toEqual([...competing, other]);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.issueMoveCommand(20, 8, { queue: true })).toBe(true);
    expect(bridge.world.getState('aoe2.pendingCommands')).toEqual([other]);
    const restored = load(bridge.saveGame());
    const seen = submissions(restored);
    restored.step(100);
    expect(seen).toEqual([
      ['unit.move', true, 0], ['unit.move', true, 0], ['queue.train', false, 0],
    ]);
  });

  it('keeps immediate admission feedback and reports one late refusal with no retries', () => {
    const { bridge } = boot();
    const seen = submissions(bridge);
    expect(bridge.issueMoveCommand(2.5, 12)).toBe(false);
    expect(bridge.world.getState(SLOT)).toEqual([]);
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(seen).toEqual([]);
    bridge.world.registerValidator('unit.move', () => ({ code: 'now_blocked', message: 'Route now closed.' }));
    bridge.setPaused(false);
    bridge.step(300);
    expect(seen.filter(([type]) => type === 'unit.move')).toEqual([['unit.move', false, 0]]);
    expect(bridge.world.getState(SLOT)).toEqual([]);
    expect(bridge.consumeCommandRejection()).toContain('Route now closed.');
    expect(bridge.consumeCommandRejection()).toBeNull();
  });

  it('rejects nested input, saves, recording snapshots and steps during the command transfer', () => {
    const { bridge } = boot();
    const recorder = new SessionRecorder({ world: bridge.world });
    recorder.connect();
    bridge.issueMoveCommand(12, 18);
    bridge.pendingCommands.push({ type: 'queue.train', data: { buildingId: 99999, unitType: 'villager' } });
    const errors: string[] = [];
    let attempts = 0;
    bridge.world.onCommandResult(() => {
      if (++attempts > 2) return;
      // Collect outside the engine callback (listener exceptions are isolated).
      for (const attempt of [
        () => bridge.issueMoveCommand(3, 10), () => bridge.saveGame(),
        () => recorder.takeSnapshot(), () => bridge.step(100),
      ]) {
        try { attempt(); } catch (error) { errors.push(String(error)); }
      }
    });
    bridge.setPaused(false);
    bridge.step(100);
    expect(errors).toHaveLength(8);
    expect(errors.every((error) => /command/i.test(error))).toBe(true);
    expect(bridge.world.tick).toBe(1);
    expect(bridge.world.getState(SLOT)).toEqual([]);
    expect(recorder.takeSnapshot().tick).toBe(1);
    recorder.disconnect();
  });

  it('reports the live counts and engine diagnostics before and after transfer', () => {
    const { bridge } = boot();
    bridge.issueMoveCommand(12, 18);
    bridge.issueMoveCommand(20, 8, { queue: true });
    bridge.pendingCommands.push({ type: 'queue.train', data: { buildingId: 99999, unitType: 'villager' } });
    expect(bridge.getDebugSnapshot()).toMatchObject({
      pendingHumanCommands: 2, pendingSystemCommands: 1,
      entityCount: [...bridge.world.getAliveEntities()].length,
    });
    const game = load(bridge.saveGame());
    expect(game.getDebugSnapshot()).toMatchObject({ pendingHumanCommands: 2, pendingSystemCommands: 1 });
    game.step(100);
    expect(game.getDebugSnapshot()).toMatchObject({
      pendingHumanCommands: 0, pendingSystemCommands: game.pendingCommands.length,
      entityCount: [...game.world.getAliveEntities()].length,
      tickDurationMs: game.world.getMetrics()?.durationMs.total ?? 0,
    });
  });

  it('a real engine halt stops later steps without consuming newly parked orders', () => {
    const { bridge } = boot();
    const seen = submissions(bridge);
    bridge.world.registerSystem({
      name: 'intentionalTickFailure', phase: 'update',
      execute() { throw new Error('fixture failure'); },
    });
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      bridge.setPaused(false);
      expect(bridge.step(100)).toEqual({ ticks: 0, refusedBecause: 'halted' });
      expect(report).toHaveBeenCalledOnce();
      expect(bridge.issueMoveCommand(12, 18)).toBe(true);
      expect(bridge.step(200)).toEqual({ ticks: 0, refusedBecause: 'halted' });
      expect(bridge.world.getState(SLOT)).toHaveLength(1);
      expect(seen).toEqual([]);
    } finally {
      report.mockRestore();
    }
  });

  it('keeps unattempted orders when loading an already finished match', () => {
    const { bridge, unit } = boot();
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    const saved = bridge.saveGame();
    const state = worldStateOf(saved);
    state['aoe2.matchState'] = { outcome: 'draw', summary: 'Draw', winCondition: 'score', scores: { 1: 0, 2: 0 } };
    const game = load(saved);
    expect(game.selectUnitsByIds([unit.id])).toBe(false);
    expect(game.step(100)).toEqual({ ticks: 0, refusedBecause: 'match-over' });
    expect(game.deleteSelectedEntity()).toBe(false);
    expect(game.deleteSelectedEntities()).toBe(0);
    expect(game.world.getState(SLOT)).toEqual(state[SLOT]);
  });

  it('a bad clock sample cannot poison or rewind the next order boundary', () => {
    const { bridge } = boot();
    bridge.issueMoveCommand(12, 18);
    bridge.setPaused(false);
    expect(bridge.step(99).ticks).toBe(0);
    expect(bridge.step(Number.NaN).ticks).toBe(0);
    expect(bridge.step(Number.POSITIVE_INFINITY).ticks).toBe(0);
    expect(bridge.step(Number.MAX_VALUE).ticks).toBe(0);
    expect(bridge.step(-200).ticks).toBe(0);
    expect(bridge.world.getState(SLOT)).toHaveLength(1);
    expect(bridge.step(1).ticks).toBe(1);
    expect(bridge.world.getState(SLOT)).toEqual([]);
  });

  it('a pause during a catch-up frame ends that frame and parks new input', () => {
    const { bridge } = boot();
    bridge.setPaused(false);
    bridge.world.onDiff(() => { if (bridge.world.tick === 1) bridge.setPaused(true); });
    expect(bridge.step(450)).toEqual({ ticks: 1, refusedBecause: 'paused' });
    expect(bridge.issueMoveCommand(12, 18)).toBe(true);
    expect(bridge.step(100)).toEqual({ ticks: 0, refusedBecause: 'paused' });
    expect(bridge.world.getState(SLOT)).toHaveLength(1);
    bridge.setPaused(false);
    expect(bridge.step(99).ticks).toBe(0);
    expect(bridge.step(1).ticks).toBe(1);
  });

  it('a diagnostic listener cannot strand commands in the engine or cause a retry', () => {
    const { bridge } = boot();
    const attempts = submissions(bridge);
    const events: string[] = [];
    bridge.issueMoveCommand(12, 18);
    bridge.pendingCommands.push(
      { type: 'queue.train', data: { buildingId: 99999, unitType: 'villager' } },
      { type: 'queue.research', data: { buildingId: 99999, technologyType: 'loom' } },
    );
    // A reentrant save throws in this listener. Leave it uncaught here.
    bridge.setAgentDispatchObserver((event) => {
      events.push(event.commandType);
      bridge.saveGame();
    });
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      bridge.setPaused(false);
      expect(bridge.step(100).ticks).toBe(1);
      expect(events).toEqual(['queue.train', 'queue.research']);
      expect(report).toHaveBeenCalledTimes(2);
      expect(report.mock.calls[0]!.map(String).join(' ')).toMatch(/command transfer/i);
    } finally {
      report.mockRestore();
      bridge.setAgentDispatchObserver(null);
    }
    expect(bridge.pendingCommands).toEqual([]);
    expect(bridge.world.getState(SLOT)).toEqual([]);
    bridge.step(100);
    expect(attempts.map(([type]) => type)).toEqual(['unit.move', 'queue.train', 'queue.research']);
  });

  it('a slow frame stops exactly at the tick resolving the game', () => {
    const bridge = createSimulationBridge('ai-rush-fixture', { gameLength: 3 });
    const unit = findOwnedUnit(bridge, 1, 'villager');
    expect(bridge.selectUnitsByIds([unit.id])).toBe(true);
    const reference = createSimulationBridge('ai-rush-fixture', { gameLength: 3 });
    while (reference.getMatchState().outcome === 'running' && reference.world.tick < 9) reference.step(100);
    const ticks = reference.world.tick;
    expect(ticks).toBeLessThan(9);
    expect(bridge.step(950)).toEqual({ ticks, refusedBecause: 'match-over' });
    expect(bridge.getMatchState().outcome).not.toBe('running');
    expect(bridge.world.tick).toBe(ticks);
    expect(bridge.step(100)).toEqual({ ticks: 0, refusedBecause: 'match-over' });
    expect(bridge.deleteSelectedEntity()).toBe(false);
    expect(bridge.deleteSelectedEntities()).toBe(0);
    expect(bridge.world.getState(SLOT)).toEqual([]);
  });
});

describe('human order persistence format', () => {
  it('upgrades legacy saves with an empty FIFO and rejects unknown versions', () => {
    const { bridge } = boot();
    for (const blob of [legacySchema1FromBridge(bridge), asSchema2Blob(bridge.saveGame())]) {
      delete worldStateOf(blob)[SLOT];
      const restored = load(blob);
      expect(restored.world.getState(SLOT)).toEqual([]);
      expect(restored.saveGame().schema).toBe(3);
    }
    expect(() => load({ ...bridge.saveGame(), schema: 4 } as unknown as SaveBlob)).toThrow(/schema mismatch/i);
  });

  it('rejects malformed queues and payloads before a bad save can take a step', () => {
    const { bridge, unit } = boot();
    const save = bridge.saveGame();
    const state = worldStateOf(save);
    for (const bad of [
      undefined, null, {}, ['unit.move'], [{ type: 'unknown', data: {} }], [{ type: 'toString', data: {} }],
      [{ type: 'unit.move', data: { unitId: unit.id, target: { x: 4, y: 'five' } } }],
      [{ type: 'unit.move', data: { unitId: unit.id, target: { x: 4, y: 5 } }, agentIssued: true }],
      [{ type: 'unit.stance', data: { unitIds: [unit.id, null], stance: 'defensive' } }],
      [{ type: 'unit.formation', data: { unitIds: [unit.id], formation: 'none' } }],
      [{ type: 'queue.train', data: { buildingId: 25, unitType: 'unknown' } }],
      [{ type: 'queue.research', data: { buildingId: 25, technologyType: 'constructor' } }],
      [{ type: 'building.action', data: { buildingId: 25, actionType: 'none' } }],
      [{ type: 'building.placeConfirm', data: { builderId: 7, buildingType: 'house', position: { x: 5, y: 1 }, additionalBuilderIds: [2.1] } }],
      [{ type: 'unit.autoGather', data: { unitId: 1, resourceId: 2, campBuildingId: 3 } }],
      [{ type: 'tribute.send', data: { playerId: 1, toPlayerId: 2, amount: -1, resource: 'food' } }],
    ]) {
      state[SLOT] = bad;
      expect(() => load(save), JSON.stringify(bad)).toThrow(/aoe2\.pendingHumanCommands/);
    }
  });
});
