import { describe, expect, it } from 'vitest';

import {
  constructionStatesCodec, playerResourcesCodec,
  matchSettingsCodec, monkCarriedRelicCodec, playerTeamsCodec, relicCountdownsCodec, TIER_3_SLOTS, wonderCountdownsCodec,
} from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge, type CreateSimulationBridgeOptions } from '../../src/game/simulation/createSimulationBridge';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTeamVictoryClockFixture } from '../../src/game/simulation/fixtures/victoryClocks';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

const WONDER = 'allied-wonder-tie-fixture';
const RELICS = 'split-relic-race-fixture';

function start(seed: string, options: CreateSimulationBridgeOptions = {}) {
  return createSimulationBridge(seed, { renderProjection: 'on-read', ...options });
}

function advance(bridge: ReturnType<typeof start>, ticks: number) {
  expect(bridge.step(ticks * 100).ticks).toBe(ticks);
}

describe('allied victory and the first pending deadline', () => {
  it('favours the human side over the first enemy Wonder on a tie, through a load and the final tick', () => {
    const game = start(WONDER);
    advance(game, 17);
    const clock = { kind: 'wonder', owner: 2, relation: 'ally', remainingTicks: 83 };
    expect(game.getMatchState()).toMatchObject({
      leadingCountdown: clock, wonderCountdownTicks: null, relicCountdownTicks: null,
    });
    expect(game.getHudState().matchState.leadingCountdown).toEqual(clock);
    const savedGame = game.saveGame();
    expect(worldStateOf(savedGame)[TIER_3_SLOTS.matchState]).not.toHaveProperty('leadingCountdown');
    const loaded = start(WONDER, { savedGame });
    expect(loaded.getMatchState().leadingCountdown).toEqual(clock);
    advance(loaded, 82);
    expect(loaded.getMatchState().leadingCountdown?.remainingTicks).toBe(1);
    advance(loaded, 1);
    expect(loaded.getMatchState()).toMatchObject({
      outcome: 'victory', winCondition: 'wonder', leadingCountdown: null, winningPlayerIds: [1, 2],
      summary: expect.stringMatching(/ally.*2/i),
    });
    const finished = loaded.saveGame();
    expect(worldStateOf(finished)[TIER_3_SLOTS.matchState]).not.toHaveProperty('winningPlayerIds');
    expect(start(WONDER, { savedGame: finished }).getMatchState().winningPlayerIds).toEqual([1, 2]);
  });

  it('does not let an ally win a tick early against a faster opponent', () => {
    const game = start(WONDER);
    const enemy = game.getEconomyState().buildings.find((b) => b.buildingType === 'wonder' && b.owner === 3)!;
    const savedGame = game.saveGame();
    const clocks = codecSlotValue(savedGame, wonderCountdownsCodec);
    clocks.find(([id]) => id === enemy.id)![1].remainingTicks = 99;
    worldStateOf(savedGame)[wonderCountdownsCodec.slot] = clocks;
    const loaded = start(WONDER, { savedGame });
    expect(loaded.getMatchState().leadingCountdown).toEqual({
      owner: 3, kind: 'wonder', relation: 'enemy', remainingTicks: 99,
    });
    advance(loaded, 99);
    expect(loaded.getMatchState()).toMatchObject({ outcome: 'defeat', winCondition: 'wonder', winningPlayerIds: [3] });
  });

  it('reports an enemy team ahead of your Wonder without pooling individual scores or clocks', () => {
    const game = start(RELICS);
    advance(game, 20);
    const clock = { kind: 'relic', owner: 2, relation: 'enemy', remainingTicks: 100 };
    expect(game.getMatchState()).toMatchObject({
      leadingCountdown: clock, wonderCountdownTicks: 140, relicCountdownTicks: null,
    });
    const savedGame = asSchema2Blob(game.saveGame());
    expect(codecSlotValue(savedGame, relicCountdownsCodec)).toEqual([
      [2, { totalTicks: 120, remainingTicks: 100, lastCompletedTick: null }],
    ]);
    const loaded = start(RELICS, { savedGame });
    expect(loaded.getMatchState().leadingCountdown).toMatchObject(clock);
    advance(loaded, 100);
    expect(loaded.getHudState().matchState).toMatchObject({
      outcome: 'defeat', winCondition: 'relic', leadingCountdown: null, winningPlayerIds: [2, 3],
      wonderCountdownTicks: null, relicCountdownTicks: null,
      scores: { 2: 150, 3: 200 }, summary: expect.stringMatching(/enemy team/i),
    });
  });

  it('credits your side for a complete set held entirely in allied monasteries', () => {
    const game = start(RELICS, { teamsByOwner: new Map([[1, 5]]) });
    advance(game, 119);
    expect(game.getMatchState()).toMatchObject({
      outcome: 'running', relicCountdownTicks: null,
      leadingCountdown: { kind: 'relic', owner: 2, relation: 'ally', remainingTicks: 1 },
    });
    advance(game, 1);
    expect(game.getMatchState()).toMatchObject({
      outcome: 'victory', winCondition: 'relic', winningPlayerIds: [1, 2, 3], summary: expect.stringMatching(/your team/i),
    });
  });

  it('falls back to the still-running Wonder when the relics are held on opposite sides', () => {
    const game = start(RELICS);
    advance(game, 8);
    const savedGame = game.saveGame();
    worldStateOf(savedGame)[playerTeamsCodec.slot] = [];
    const loaded = start(RELICS, { savedGame });
    expect(loaded.getMatchState().leadingCountdown).toEqual({
      owner: 1, kind: 'wonder', relation: 'self', remainingTicks: 152,
    });
    advance(loaded, 1);
    expect(codecSlotValue(loaded.saveGame(), relicCountdownsCodec)).toEqual([]);
    expect(loaded.getMatchState().leadingCountdown).toEqual({
      owner: 1, kind: 'wonder', relation: 'self', remainingTicks: 151,
    });
    advance(loaded, 151);
    expect(loaded.getMatchState()).toMatchObject({ outcome: 'victory', winCondition: 'wonder' });
  });

  it.each([
    [WONDER, 'wonder', 3], [RELICS, 'monastery', 1],
  ] as const)('cannot inherit a victory from an unfinished %s', (seed, type, owner) => {
    const game = start(seed);
    advance(game, 1);
    const site = game.getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === type)!;
    const savedGame = game.saveGame();
    const held = constructionStatesCodec.deserialize(codecSlotValue(savedGame, constructionStatesCodec));
    held.set(site.id, {
      isComplete: false, buildProgressTicks: 0, totalBuildTicks: 2400, populationProvided: 0,
      width: site.footprintWidth, height: site.footprintHeight,
    });
    worldStateOf(savedGame)[constructionStatesCodec.slot] = constructionStatesCodec.serialize(held);
    const loaded = start(seed, { savedGame });
    expect(loaded.getMatchState().leadingCountdown?.owner).toBe(owner);
    advance(loaded, seed === WONDER ? 99 : 159);
    expect(loaded.getMatchState()).toMatchObject({ winningPlayerIds: [owner], winCondition: 'wonder' });
  });

  it('ignores the countdown of a seat no longer in the match', () => {
    const game = start(WONDER);
    const savedGame = game.saveGame();
    const slots = codecSlotValue(savedGame, playerResourcesCodec);
    worldStateOf(savedGame)[playerResourcesCodec.slot] = slots.filter(([owner]) => owner !== 2);
    const loaded = start(WONDER, { savedGame });
    expect(loaded.getMatchState().leadingCountdown?.owner).toBe(3);
    advance(loaded, 100);
    expect(loaded.getMatchState().winningPlayerIds).toEqual([3]);
  });

  it('uses the Wonder first in a cross-condition tie and the human first in a Wonder tie', () => {
    for (const seed of ['wonder-relic-tie-fixture', 'two-wonder-tie-fixture']) {
      const game = start(seed);
      advance(game, 1);
      expect(game.getMatchState().leadingCountdown).toEqual({
        owner: 1, kind: 'wonder', relation: 'self', remainingTicks: 9,
      });
    }
  });

  it('never counts live map relics as team holdings', () => {
    const game = start('relic-gold-fixture', { teamsByOwner: new Map([[1, 5], [2, 5]]) });
    advance(game, 1);
    expect(game.getMatchState().leadingCountdown).toBeNull();
    expect(game.getMatchState().winningPlayerIds).toBeUndefined();
  });

  it('does not give a score win to the highest scorer’s allies', () => {
    const game = start('score-timer-defeat-fixture', { teamsByOwner: new Map([[1, 7], [2, 5], [3, 5]]) });
    expect(stepBridgeUntil(game, () => game.getMatchState().outcome !== 'running', { maxSteps: 120 })).toBe(true);
    expect(game.getMatchState()).toMatchObject({ outcome: 'defeat', winCondition: 'score', winningPlayerIds: [2] });
  });

  it('distinguishes losing the last holding on the same tick that an ally wins', () => {
    const game = start(WONDER);
    advance(game, 99);
    const last = game.getEconomyState().buildings.find(b => b.owner === 1)!;
    game.world.runMaintenance(() => game.world.destroyEntity(last.id));
    advance(game, 1);
    expect(game.getMatchState()).toMatchObject({
      outcome: 'defeat', winCondition: 'wonder', winningPlayerIds: [2],
      summary: expect.stringMatching(/eliminated.*ally.*2/i),
    });
    expect(game.getMatchState().summary).not.toMatch(/victor/i);
  });

  it('does not credit an ally already eliminated before the Wonder finishes', () => {
    const scenario = createTeamVictoryClockFixture(WONDER);
    // Seat 4 defaults to Chinese, whose free villagers would keep it alive.
    scenario.starts.push({ owner: 4, townCenter: { x: 8, y: 28 }, disableAi: true, team: 7, civilization: 'Franks' });
    scenario.spawns.push(ownedSpawn('stone-wall', 4, 8, 28));
    const sight = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(WONDER, sight, undefined, 'live', { scenario }).saveGame();
    const game = start(WONDER, { savedGame });
    advance(game, 100);
    const last = game.getEconomyState();
    expect(last.units.filter(u => u.owner === 4)).toEqual([]);
    expect(last.buildings.filter(b => b.owner === 4).map(b => b.buildingType)).toEqual(['stone-wall']);
    expect(game.getMatchState().scores).toHaveProperty('4');
    expect(game.getMatchState().winningPlayerIds).toEqual([1, 2]);
  });

  it('does not guess the winner from scores if several sides survive personal elimination', () => {
    const scenario = createTeamVictoryClockFixture(RELICS);
    scenario.spawns = scenario.spawns.filter((s) => s.owner !== 1);
    const sight = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(RELICS, sight, undefined, 'live', { scenario }).saveGame();
    const game = start(RELICS, { savedGame });
    advance(game, 1);
    expect(game.getMatchState()).toMatchObject({ outcome: 'defeat', winCondition: 'conquest', winningPlayerIds: [] });
  });

  it('does not overturn an already recorded individual result when opening an old finished match', () => {
    const game = start(WONDER);
    advance(game, 100);
    const savedGame = asSchema2Blob(game.saveGame());
    const terminal = worldStateOf(savedGame)[TIER_3_SLOTS.matchState] as { outcome: string; summary: string };
    terminal.outcome = 'defeat';
    terminal.summary = 'Wonder Defeat: an enemy Wonder endured the countdown.';
    // The older rules chose the first completed enemy Wonder by insertion,
    // even if both enemies were allies or the later owner had a lower ID.
    for (const teams of [codecSlotValue(savedGame, playerTeamsCodec), [], [[2, 7], [3, 7]]]) {
      worldStateOf(savedGame)[playerTeamsCodec.slot] = teams;
      expect(start(WONDER, { savedGame }).getMatchState()).toMatchObject({
        outcome: 'defeat', winCondition: 'wonder', winningPlayerIds: [3], summary: terminal.summary,
      });
    }
  });

  it('resets a shared relic clock when a monastery falls and restarts only upon redeposit', () => {
    const scenario = createTeamVictoryClockFixture(RELICS);
    scenario.starts[0]!.team = 5;
    scenario.spawns = scenario.spawns.filter((s) => s.kind !== 'wonder');
    scenario.spawns.push(
      ownedSpawn('monastery', 1, 5, 16, { startingRelicsInMonastery: 1 }),
      ownedSpawn('monastery', 1, 14, 16),
      ownedSpawn('monk', 1, 9, 16, { vision: 11 }),
    );
    const vision = new LayeredVisibilityMap(scenario.width, scenario.height);
    const savedGame = createWorld(RELICS, vision, undefined, 'live', { scenario }).saveGame();
    const game = start(RELICS, { savedGame });
    advance(game, 15);
    expect(game.getMatchState().leadingCountdown).toMatchObject({ kind: 'relic', owner: 1, remainingTicks: 105 });
    expect(game.selectEntityAtCell(5, 16)).toBe(true);
    expect(game.deleteSelectedEntity()).toBe(true);
    advance(game, 1);
    expect(game.getMatchState().leadingCountdown).toBeNull();
    const { resources, units, buildings } = game.getEconomyState();
    const relic = resources.find((r) => r.resourceType === 'relic')!;
    const monk = units.find((u) => u.unitType === 'monk')!;
    const home = buildings.find((b) => b.owner === 1 && b.buildingType === 'monastery')!;
    expect(game.selectUnitsByIds([monk.id])).toBe(true);
    expect(game.issueContextCommandAtEntity(relic.id)).toBe(true);
    expect(stepBridgeUntil(game, () => {
      const hands = game.world.getState(monkCarriedRelicCodec.slot) as [number, number][] | undefined;
      return new Map(hands).get(monk.id) === relic.id;
    }, { maxSteps: 150 })).toBe(true);
    expect(game.getMatchState().leadingCountdown).toBeNull();
    expect(game.issueContextCommandAtEntity(home.id)).toBe(true);
    expect(stepBridgeUntil(game, () => game.getMatchState().relicCountdownTicks !== null, { maxSteps: 250 })).toBe(true);
    expect(game.getMatchState().leadingCountdown).toMatchObject({ kind: 'relic', owner: 1, remainingTicks: 119 });
  });

  it('resolves a stored earlier completion before a later Wonder even when both read zero', () => {
    const seed = 'wonder-relic-tie-fixture';
    const game = start(seed);
    advance(game, 4);
    const savedGame = game.saveGame();
    const state = worldStateOf(savedGame);
    const clocks = codecSlotValue(savedGame, wonderCountdownsCodec);
    clocks[0]![1] = { remainingTicks: 0, totalTicks: 4, lastCompletedTick: 4 };
    state[wonderCountdownsCodec.slot] = clocks;
    state[relicCountdownsCodec.slot] = [[1, { remainingTicks: 0, totalTicks: 3, lastCompletedTick: 3 }]];
    const loaded = start(seed, { savedGame });
    advance(loaded, 1);
    expect(loaded.getMatchState()).toMatchObject({ outcome: 'victory', winCondition: 'relic' });
  });

  it('suppresses fresh and stale clocks under Conquest Only, even completed clocks in an old save', () => {
    const seed = 'wonder-relic-tie-fixture';
    const fresh = start(seed, { victory: 'conquest-only' });
    expect(fresh.getMatchState()).toMatchObject({
      wonderCountdownTicks: null, relicCountdownTicks: null, leadingCountdown: null,
    });
    expect(codecSlotValue(fresh.saveGame(), wonderCountdownsCodec)).toEqual([]);
    const game = start(seed);
    advance(game, 2);
    const savedGame = asSchema2Blob(game.saveGame());
    const state = worldStateOf(savedGame);
    state[matchSettingsCodec.slot] = { conquestOnly: true };
    const clocks = codecSlotValue(savedGame, relicCountdownsCodec);
    clocks[0]![1].lastCompletedTick = 2;
    state[relicCountdownsCodec.slot] = clocks;
    const loaded = start(seed, { savedGame });
    advance(loaded, 12);
    expect(loaded.getMatchState()).toMatchObject({
      outcome: 'running', wonderCountdownTicks: null, relicCountdownTicks: null, leadingCountdown: null,
    });
  });
});
