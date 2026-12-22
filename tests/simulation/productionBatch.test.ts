import { describe, expect, it } from 'vitest';

import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../../src/game/simulation/replay/replayWorldContext';
import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { playerResourcesCodec, productionQueuesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';
import { selectOwnedBuildingDirect, selectOwnedUnitDirect, stepBridgeUntil } from './createSimulationBridge.helpers';

const rich = 'blacksmith-progression-fixture';

function base(seed = rich) {
  const game = createSimulationBridge(seed);
  expect(selectOwnedBuildingDirect(game, 1, 'town-center')).toBe(true);
  return game;
}

function villagers(game: SimulationBridge, count: number) {
  for (let i = 0; i < count; i++) expect(game.queueTrainUnit('villager')).toBe(true);
}

describe('a shared building queue for units and research', () => {
  it('stages up to five single orders, without changing the price or the pause save format', () => {
    const b = base();
    b.setPaused(true);
    const id = b.getSelectionState().selectedEntityId!;
    expect(b.queueTrainUnit('villager', true)).toBe(true);
    expect(b.getHudState().playerResources.food).toBe(8000);
    expect(b.getSelectionState().queue).toHaveLength(0);
    const save = b.saveGame();
    expect(b.getSelectionState().pendingProduction).toEqual(Array(5).fill({ kind: 'unit', type: 'villager' }));
    expect(b.saveGame()).toEqual(save);
    expect(save.schema).toBe(3);
    expect(worldStateOf(save)['aoe2.pendingHumanCommands']).toEqual(Array.from({ length: 5 }, () => ({
      type: 'queue.train', data: { buildingId: id, unitType: 'villager' },
    })));
    const loaded = createSimulationBridge('ignored', { savedGame: JSON.parse(JSON.stringify(save)) });
    expect(loaded.selectEntityById(id)).toBe(true);
    expect(loaded.getSelectionState().pendingProduction).toEqual(Array(5).fill({ kind: 'unit', type: 'villager' }));
    loaded.step(100);
    expect(loaded.getSelectionState().pendingProduction).toBeUndefined();
    expect(loaded.getSelectionState().queue.map(item => item.unitType)).toEqual(Array(5).fill('villager'));
    expect(loaded.getHudState().playerResources.food).toBe(7750);
  });

  it('budgets a partial batch against prior unspent orders and gives one reason', () => {
    const b = base('aoe2-prototype');
    villagers(b, 1);
    expect(b.queueTrainUnit('villager', true)).toBe(true);
    expect(b.consumeCommandRejection()).toBe('Accepted 3 of 5. Not enough food.');
    expect(b.consumeCommandRejection()).toBeNull();
    expect(b.queueTrainUnit('villager', true)).toBe(false);
    expect(b.consumeCommandRejection()).toBe('Not enough food.');
    expect(b.getDebugSnapshot().pendingHumanCommands).toBe(4);
    b.step(100);
    expect(b.getSelectionState().queue).toHaveLength(4);
    expect(b.getHudState().playerResources.food).toBe(0);
  });

  it('counts paid and reserved slots on the selected card without inventing progress', () => {
    const b = base();
    villagers(b, 14);
    b.step(100);
    b.setPaused(true);
    expect(b.queueResearch('loom')).toBe(true);
    const state = b.getSelectionState();
    expect(state.queue).toHaveLength(14);
    expect(state.pendingProduction).toEqual([{ kind: 'technology', type: 'loom' }]);
    expect(state.unavailableCommands).toContainEqual({ kind: 'train', id: 'villager', reason: expect.stringMatching(/queue is full/i) });
    expect(selectOwnedBuildingDirect(b, 1, 'barracks')).toBe(true);
    expect(b.getSelectionState().pendingProduction).toBeUndefined();
    expect(b.queueTrainUnit('militia')).toBe(true);
    expect(b.getSelectionState().pendingProduction).toEqual([{ kind: 'unit', type: 'militia' }]);
    expect(selectOwnedBuildingDirect(b, 1, 'town-center')).toBe(true);
    expect(b.getSelectionState().pendingProduction).toEqual([{ kind: 'technology', type: 'loom' }]);
    b.setPaused(false);
    b.step(100);
    expect(b.getSelectionState().pendingProduction).toBeUndefined();
    expect(b.getSelectionState().queue).toHaveLength(15);
  });

  it('includes the active item and pending research in the fifteen slots', () => {
    const b = base();
    villagers(b, 11);
    b.step(100);
    expect(b.queueResearch('loom')).toBe(true);
    expect(b.queueTrainUnit('villager', true)).toBe(true);
    expect(b.consumeCommandRejection()).toMatch(/Accepted 3 of 5.*queue is full/i);
    expect(b.queueTrainUnit('villager')).toBe(false);
    expect(b.consumeCommandRejection()).toMatch(/queue is full/i);
    b.step(100);
    const { queue, unavailableCommands } = b.getSelectionState();
    expect(queue).toHaveLength(15);
    expect(queue[11]!.technologyType).toBe('loom');
    expect(unavailableCommands).toContainEqual({ kind: 'train', id: 'villager', reason: expect.stringMatching(/queue is full/i) });
    expect(b.getHudState().playerResources.food).toBe(7300);
    expect(b.getHudState().playerResources.gold).toBe(7950);
  });

  it('refuses both orders at capacity and spends nothing for refused research', () => {
    const b = base();
    villagers(b, 15);
    expect(b.queueResearch('loom')).toBe(false);
    b.step(100);
    const id = b.getSelectionState().selectedEntityId!;
    const stock = { ...b.getHudState().playerResources };
    const full = { accepted: false, code: 'queue_full' };
    expect(b.world.precheckCommand('queue.train', { buildingId: id, unitType: 'villager' })).toMatchObject(full);
    expect(b.world.precheckCommand('queue.research', { buildingId: id, technologyType: 'loom' })).toMatchObject(full);
    expect(b.getSelectionState().unavailableCommands).toContainEqual({
      kind: 'research', id: 'loom', reason: expect.stringMatching(/queue is full/i),
    });
    expect(b.queueTrainUnit('villager', true)).toBe(false);
    expect(b.queueResearch('loom')).toBe(false);
    b.step(100);
    expect(b.getSelectionState().queue).toHaveLength(15);
    expect(b.getHudState().playerResources).toEqual(stock);
    expect(selectOwnedBuildingDirect(b, 1, 'barracks')).toBe(true);
    expect(b.queueTrainUnit('militia')).toBe(true);
  });

  it('reserves one house price for colliding sites before quoting archers', () => {
    const seed = 'feudal-blacksmith-fixture';
    const savedGame = createSimulationBridge(seed).saveGame();
    const wallets = playerResourcesCodec.deserialize(codecSlotValue(savedGame, playerResourcesCodec));
    wallets.get(1)!.wood = 125;
    worldStateOf(savedGame)[playerResourcesCodec.slot] = playerResourcesCodec.serialize(wallets);
    const b = createSimulationBridge(seed, { savedGame });
    b.setPaused(true);
    expect(selectOwnedUnitDirect(b, 1, 'villager')).toBe(true);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(6, 13, { queue: true })).toBe(true);
    expect(b.confirmBuildingPlacement(7, 13, { queue: true })).toBe(true);
    expect(selectOwnedBuildingDirect(b, 1, 'archery-range')).toBe(true);
    expect(b.queueTrainUnit('archer', true)).toBe(true);
    expect(b.consumeCommandRejection()).toBe('Accepted 4 of 5. Not enough wood.');
    b.setPaused(false);
    b.step(100);
    expect(b.getEconomyState().buildings.filter(o => o.owner === 1 && o.buildingType === 'house')).toHaveLength(1);
    expect(b.getSelectionState().queue).toHaveLength(4);
    expect(b.getHudState().playerResources.wood).toBe(0);
  });

  it('budgets sales, purchases and rising prices while paused, without settling them early', () => {
    for (const buy of [false, true]) {
      const b = base('trade-route-fixture');
      b.setPaused(true);
      expect(selectOwnedBuildingDirect(b, 1, 'market')).toBe(true);
      const stock = { ...b.getHudState().playerResources };
      for (let i = 0; i < 8; i++) expect(b.issueMarketAction('sell-food')).toBe(true);
      if (buy) expect(b.issueMarketAction('buy-food')).toBe(true);
      expect(selectOwnedBuildingDirect(b, 1, 'town-center')).toBe(true);
      expect(b.queueTrainUnit('villager', true)).toBe(true);
      expect(b.getHudState().playerResources).toEqual(stock);
      expect(b.consumeCommandRejection()).toBe(buy ? null : 'Accepted 4 of 5. Not enough food.');
      b.setPaused(false);
      b.step(100);
      expect(b.getSelectionState().queue).toHaveLength(buy ? 5 : 4);
      expect(b.getHudState().playerResources.food).toBe(buy ? 50 : 0);
    }
  });

  it('validates the unit before looking up the price for a batch', () => {
    const b = base();
    expect(b.queueTrainUnit('unknown' as 'villager', true)).toBe(false);
    expect(b.consumeCommandRejection()).toMatch(/Cannot train/i);
    expect(b.getDebugSnapshot().pendingHumanCommands).toBe(0);
  });

  it('ignores a missing producer left in a paused save when quoting the next batch', () => {
    const b = base('aoe2-prototype');
    const id = b.getSelectionState().selectedEntityId!;
    const savedGame = b.saveGame();
    worldStateOf(savedGame)['aoe2.pendingHumanCommands'] = [
      { type: 'queue.train', data: { buildingId: 99999, unitType: 'villager' } },
    ];
    const loaded = createSimulationBridge('ignored', { savedGame });
    expect(loaded.selectEntityById(id)).toBe(true);
    expect(loaded.queueTrainUnit('villager', true)).toBe(true);
    expect(loaded.consumeCommandRejection()).toBe('Accepted 4 of 5. Not enough food.');
    loaded.step(100);
    expect(loaded.getSelectionState().queue).toHaveLength(4);
    expect(loaded.getHudState().playerResources.food).toBe(0);
  });

  it('rechecks the last place at execution and leaves no research charge or claim behind', () => {
    const b = base();
    villagers(b, 14);
    b.step(100);
    const buildingId = b.getSelectionState().selectedEntityId!;
    const savedGame = b.saveGame();
    // Both individually affordable orders were parked by an earlier version.
    worldStateOf(savedGame)['aoe2.pendingHumanCommands'] = [
      { type: 'queue.train', data: { buildingId, unitType: 'villager' } },
      { type: 'queue.research', data: { buildingId, technologyType: 'loom' } },
    ];
    const restored = createSimulationBridge('ignored', { savedGame });
    expect(restored.selectEntityById(buildingId)).toBe(true);
    restored.step(100);
    expect(restored.getSelectionState().queue).toHaveLength(15);
    expect(restored.getHudState().playerResources).toMatchObject({ food: 7250, gold: 8000 });
    expect(restored.getSelectionState().unavailableCommands.find(c => c.id === 'loom')?.reason).toMatch(/queue is full/i);
  });

  it('shows a pending sixteenth order at an uncapped replay checkpoint without changing the recording', () => {
    const game = base();
    const id = game.getSelectionState().selectedEntityId!;
    game.setPaused(true);
    expect(game.queueTrainUnit('villager')).toBe(true);
    const saved = game.saveGame();
    worldStateOf(saved)[productionQueuesCodec.slot] = [[id, Array.from({ length: 15 }, () => ({
      kind: 'unit', label: 'villager', unitType: 'villager', remainingTicks: 200, totalTicks: 250, isBlocked: false,
    }))]];
    for (const legacyMatchRules of [true, false]) {
      const world = createReplayWorldOnly(structuredClone(saved.worldSnapshot), { legacyMatchRules });
      const api = getReplayWorldContext(world)!.api!;
      expect(api.selectEntityById(id)).toBe(true);
      const original = structuredClone(api.saveGame());
      const card = api.getSelectionState();
      expect(card.queue).toHaveLength(15);
      expect(card.pendingProduction ?? []).toEqual(legacyMatchRules ? [{ kind: 'unit', type: 'villager' }] : []);
      expect(!!card.uncappedProduction).toBe(legacyMatchRules);
      expect(card.unavailableCommands?.some(item => item.reason.includes('Queue is full')) ?? false).toBe(!legacyMatchRules);
      expect(api.saveGame()).toEqual(original);
    }
  });

  it('retains an older overfull queue and accepts work again when two slots have drained', () => {
    // One resident leaves space for both graduates. The normal opening is housed after one.
    const b = base('feudal-missing-prereq-fixture');
    const id = b.getSelectionState().selectedEntityId!;
    const savedGame = asSchema2Blob(b.saveGame());
    worldStateOf(savedGame)[productionQueuesCodec.slot] = [[id, Array.from({ length: 16 }, () => ({
      kind: 'unit', label: 'villager', unitType: 'villager', remainingTicks: 1, totalTicks: 250, isBlocked: false,
    }))]];
    const loaded = createSimulationBridge('ignored', { savedGame });
    expect(loaded.selectEntityById(id)).toBe(true);
    expect(loaded.getSelectionState().queue).toHaveLength(16);
    expect(loaded.queueTrainUnit('villager')).toBe(false);
    expect(stepBridgeUntil(loaded, () => loaded.getSelectionState().queue.length === 14, { maxSteps: 40 })).toBe(true);
    expect(loaded.queueResearch('loom')).toBe(true);
    loaded.step(100);
    expect(loaded.getSelectionState().queue.at(-1)?.technologyType).toBe('loom');
  });
});
