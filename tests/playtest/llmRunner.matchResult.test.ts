import { describe, expect, it, vi } from 'vitest';
import { makePlaywrightHost } from '../../scripts/playtest-llm-host.mjs';
import { makeAgentApi } from '../../src/app/bootstrap/browserTestAgentApi';
import { buildConformanceDigest, computeRunMetrics } from '../../src/game/playtest/conformanceProbe';
import { runLlmPlaytest } from '../../src/game/playtest/llmRunner';
import { MockProvider } from '../../src/game/playtest/llmProviders';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { MIN_BUNDLE, STRATEGY_OK, StubHost, TACTICAL_OK_NO_COMMANDS, makeAgent } from './llmRunnerTestKit';

const RELICS = 'split-relic-race-fixture';
const WONDER = 'allied-wonder-tie-fixture';
// The timer resolves in postUpdate at world tick 30, before its increment.
const SCORE_STEPS = 31;
type Game = ReturnType<typeof createSimulationBridge>;

function razeBuildings(game: Game, owner: number) {
  const buildings = game.getEconomyState().buildings.filter(building => building.owner === owner);
  game.world.runMaintenance(() => buildings.forEach(building => game.world.destroyEntity(building.id)));
}

// Run the real browser adapter against a local page stand-in. Only the
// unrelated camera/snapshot, recorder and model are doubles. The world,
// HUD projection, end tick, host probes, envelope and digest are live.
async function score(game: Game, maxTicks: number) {
  const api = makeAgentApi(() => game, {} as Parameters<typeof makeAgentApi>[1], () => {
    throw new Error('No recording required');
  });
  const stub = new StubHost(MIN_BUNDLE);
  vi.stubGlobal('window', {
    __AOE2_TEST__: {
      agent: api, isBooted: () => true, setPaused: game.setPaused, getRenderState: game.getRenderState,
      advanceTicks: (count: number) => game.step(count * 100),
    },
  });
  try {
    const host = await makePlaywrightHost({
      waitForFunction: (ready: () => boolean) => expect(ready()).toBe(true),
      evaluate: async (fn: (value: unknown) => unknown, arg?: unknown) => structuredClone(fn(arg)),
    });
    const { envelope } = await runLlmPlaytest({
      host: {
        ...host, snapshotForAgent: owner => stub.snapshotForAgent(owner), exportBundle: async () => MIN_BUNDLE,
      },
      agent: makeAgent(new MockProvider({
        responses: [{ content: STRATEGY_OK }, { content: TACTICAL_OK_NO_COMMANDS }],
      })),
      config: { ownerId: 2, maxTicks, decisionIntervalTicks: maxTicks, screenshotEnabled: false },
    });
    expect(envelope.errorMessage).toBeUndefined();
    const digest = buildConformanceDigest(computeRunMetrics(envelope, []), []);
    return { envelope, digest };
  } finally {
    vi.unstubAllGlobals();
  }
}

describe('winner through the browser host and playtest runner', () => {
  it.each([
    [RELICS, 120, 5, [2, 3]],
    [WONDER, 100, 7, [1, 2]],
  ] as const)('reports the winning side in %s while opponents remain alive', async (seed, tick, teamId, ownerIds) => {
    const game = createSimulationBridge(seed);
    const { envelope, digest } = await score(game, tick);
    expect(game.getMatchState().winningPlayerIds).toEqual(ownerIds);
    expect(envelope).toMatchObject({ stopReason: 'stopWhen', ticksRun: tick });
    expect(envelope.winner).toEqual({ kind: 'team', teamId, ownerIds });
    expect(digest).toContain(`winner: team ${teamId} (owners ${ownerIds.join(', ')})`);
  });

  it('preserves the survivor census one tick before the relic victory', async () => {
    const { envelope } = await score(createSimulationBridge(RELICS), 119);
    expect(envelope.stopReason).toBe('maxTicks');
    expect(envelope.winner).toEqual({ kind: 'in-progress', aliveOwners: [1, 2, 3, 4] });
  });

  it('reports a conquest by all surviving allies', async () => {
    const game = createSimulationBridge(WONDER);
    razeBuildings(game, 3);
    const { envelope, digest } = await score(game, 1);
    expect(game.getMatchState()).toMatchObject({ winCondition: 'conquest', winningPlayerIds: [1, 2] });
    expect(envelope.winner).toEqual({ kind: 'team', teamId: 7, ownerIds: [1, 2] });
    expect(digest).toContain('winner: team 7 (owners 1, 2)');
  });

  it('preserves both individual top scorers even when they are allies', async () => {
    const game = createSimulationBridge(WONDER, {
      gameLength: 1, teamsByOwner: new Map([[1, 7], [2, 5], [3, 5]]),
    });
    const { envelope, digest } = await score(game, 2);
    expect(game.getMatchState()).toMatchObject({ winCondition: 'score', winningPlayerIds: [2, 3] });
    expect(envelope.winner).toEqual({ kind: 'finished', outcome: 'defeat', ownerIds: [2, 3] });
    expect(digest).toContain('winning owners 2, 3');
  });

  it('does not credit a score winner’s living ally', async () => {
    const game = createSimulationBridge('score-timer-defeat-fixture', {
      teamsByOwner: new Map([[1, 7], [2, 5], [3, 5]]),
    });
    const { envelope } = await score(game, SCORE_STEPS);
    expect(game.getMatchState().winningPlayerIds).toEqual([2]);
    expect(envelope.winner).toEqual({ kind: 'winner', ownerId: 2 });
  });

  it('reports a draw with living players at the score deadline', async () => {
    const { envelope, digest } = await score(createSimulationBridge('score-timer-draw-fixture'), SCORE_STEPS);
    expect(envelope.stopReason).toBe('stopWhen');
    expect(envelope.winner).toEqual({ kind: 'tie' });
    expect(digest).not.toContain('no survivors');
  });

  it('labels personal elimination as terminal without awarding either remaining side', async () => {
    const game = createSimulationBridge(RELICS);
    razeBuildings(game, 1);
    const { envelope, digest } = await score(game, 1);
    expect(game.getMatchState()).toMatchObject({ outcome: 'defeat', winningPlayerIds: [] });
    expect(envelope.stopReason).toBe('stopWhen');
    expect(envelope.winner).toEqual({ kind: 'finished', outcome: 'defeat', ownerIds: [] });
    expect(digest).toContain('defeat');
    expect(digest).not.toContain('in-progress');
  });
});
