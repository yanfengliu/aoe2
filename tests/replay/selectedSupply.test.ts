import { SessionRecorder, type SessionBundle } from 'civ-engine';
import { expect, it } from 'vitest';
import { createReplayController } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GameCommands, GameEvents } from '../../src/game/simulation/bridge/pureHelpers';

function recordedGathering() {
  const live = createSimulationBridge('aoe2-prototype');
  const recorder = new SessionRecorder({
    world: live.world, snapshotInterval: null, terminalSnapshot: false,
    sourceKind: 'session', sourceLabel: 'selected-supply',
  });
  recorder.connect();
  const bushes = live.getEconomyState().resources.filter(r => r.resourceType === 'berry-bush');
  const home = bushes.find(r => r.baseOwner === 1)!;
  const away = bushes.find(r => r.baseOwner === 2)!;
  expect(live.selectOwnedUnitsByTypeInRect('villager', 0, 0, 39, 39)).toBe(true);
  expect(live.issueContextCommand(home.x, home.y)).toBe(true);
  for (let i = 0; i < 125; i++) live.step(100);
  recorder.disconnect();
  const bundle = recorder.toBundle() as unknown as SessionBundle<GameEvents, GameCommands>;
  let bridge = live;
  const replay = createReplayController({
    isLivePaused: () => false,
    bridgeCell: { current: () => bridge, replace: next => { bridge = next; } },
  });
  replay.enterReplay(bundle, bundle.metadata.startTick);
  return { replay, home, away, read: () => bridge };
}

it('keeps the reference through hidden harvesting and restores the updated amount only in sight', () => {
  const { replay, home, read } = recordedGathering();
  try {
    expect(read().selectEntityById(home.id)).toBe(true);
    const refs = read().getSelectedEntityRefs();
    expect(read().getSelectionState().resourceAmount).toBe(home.amount);
    replay.setFogOwner(2);
    for (const tick of [0, 125]) {
      if (tick) replay.scrubTo(tick);
      expect(read().getRenderState().entities.some(e => e.id === home.id)).toBe(false);
      expect(read().getSelectedEntityRefs()).toEqual(refs);
      expect(read().getSelectionState()).toMatchObject({
        selectedCount: 0, resourceAmount: null, resourceMaxAmount: null, inventory: null,
      });
    }
    replay.setFogOwner(1);
    const card = read().getSelectionState();
    expect(card.selectedEntityId).toBe(home.id);
    expect(card.resourceAmount).toBeLessThan(home.amount);
    expect(card.inventory).toContain(String(card.resourceAmount));
  } finally { replay.exitReplay(); }
});

it('allows a direct resource pick only from the current perspective', () => {
  const { replay, home, away, read } = recordedGathering();
  try {
    replay.setFogOwner(2);
    expect(read().getRenderState().entities.some(e => e.id === away.id && !e.isMemory)).toBe(true);
    expect(read().selectEntityById(away.id)).toBe(true);
    expect(read().getSelectionState().resourceAmount).toBe(away.amount);
    expect(read().selectEntityById(home.id)).toBe(false);
    expect(read().getSelectionState().selectedEntityId).toBe(away.id);
  } finally { replay.exitReplay(); }
});

it('lets a player inspect allied resources through shared vision in live and deferred projections', () => {
  for (const renderProjection of [undefined, 'on-read'] as const) {
    const live = createSimulationBridge('aoe2-prototype', {
      renderProjection, playerCount: 3, teamsByOwner: new Map([[1, 1], [2, 1], [3, 2]]),
    });
    const bush = live.getEconomyState().resources.find(r =>
      r.resourceType === 'berry-bush' && r.baseOwner === 2 && !live.isCellVisibleForOwner(1, r.x, r.y),
    )!;
    expect(live.isCellVisibleForOwner(2, bush.x, bush.y)).toBe(true);
    expect(live.selectEntityById(bush.id)).toBe(true);
    expect(live.getSelectionState().resourceAmount).toBe(bush.amount);
    expect(live.getRenderState().entities.find(e => e.id === bush.id)?.selected).toBe(true);
  }
});

it('keeps the group for the original perspective without describing unseen members', () => {
  const { replay, read } = recordedGathering();
  try {
    expect(read().selectUnitsInBox(0, 0, 20, 20)).toBe(true);
    const group = read().getSelectionState();
    expect(group.selectedCount).toBeGreaterThan(1);
    const refs = read().getSelectedEntityRefs();
    replay.setFogOwner(2);
    expect(read().getSelectionState().selectedEntityIds).toEqual([]);
    expect(read().getSelectionState().activityBreakdown).toBeNull();
    expect(read().getSelectedEntityRefs()).toEqual(refs);
    replay.setFogOwner(1);
    expect(read().getSelectionState().selectedEntityIds).toEqual(group.selectedEntityIds);
  } finally { replay.exitReplay(); }
});

it('hides a retained building card as soon as the replay perspective loses sight', () => {
  const { replay, read } = recordedGathering();
  try {
    const hall = read().getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!;
    replay.setFogOwner(2);
    expect(read().selectEntityById(hall.id)).toBe(true);
    const card = read().getSelectionState();
    expect(card.selectedKind).toBe('building');
    expect(card.resourceAmount).toBeNull();
    expect(card.inventory).toMatch(/garrisoned/);
    expect(card.health).not.toBeNull();
    const refs = read().getSelectedEntityRefs();
    replay.setFogOwner(1);
    expect(read().getRenderState().entities.some(e => e.id === hall.id)).toBe(false);
    expect(read().getSelectionState()).toMatchObject({
      selectedCount: 0, health: null, inventory: null, selectedEntityId: null,
    });
    replay.scrubTo(125);
    expect(read().getSelectedEntityRefs()).toEqual(refs);
    expect(read().getSelectionState().selectedCount).toBe(0);
    replay.setFogOwner(2);
    expect(read().getSelectionState()).toMatchObject({
      selectedEntityId: hall.id, inventory: card.inventory, health: card.health,
    });
  } finally { replay.exitReplay(); }
});

// A hidden primary used to traverse even the thousands of terrain tiles
// for each card read. Count reads in the joined frame without changing it.
it('checks the retained selection without walking the terrain on a miss', () => {
  const { replay, home, read } = recordedGathering();
  try {
    expect(read().selectEntityById(home.id)).toBe(true);
    replay.setFogOwner(2);
    const entities = read().getRenderState().entities;
    const firstTile = entities[0]!;
    expect(firstTile.kind).toBe('tile');
    let visited = 0;
    Object.defineProperty(entities, 0, { configurable: true, get() { visited++; return firstTile; } });
    try {
      expect(read().getSelectionState().selectedCount).toBe(0);
      expect(visited).toBe(0);
    } finally {
      Object.defineProperty(entities, 0, { value: firstTile, writable: true, configurable: true });
    }
  } finally { replay.exitReplay(); }
});
