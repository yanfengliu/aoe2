// @vitest-environment jsdom
// Real simulation and browser API. The camera/renderer here are stand-ins.
// tests/browser/debug-performance.spec.ts checks the live view and controls.
import { stateDigest } from 'civ-engine';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installBrowserTestApi } from '../../src/app/bootstrap/browserTestApi';
import type { AoeVoxelGameView } from '../../src/app/AoeVoxelGameView';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { worldToIso } from '../../src/rendering/isometricProjection';

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const dispose of cleanups.splice(0).reverse()) dispose();
  vi.restoreAllMocks();
  delete window.advanceTime;
  delete window.render_game_to_text;
});

function install() {
  let bridge = createSimulationBridge('aoe2-prototype');
  const tc = bridge.getRenderState().entities.find((entity) => entity.entityType === 'town-center' && entity.owner === 1)!;
  const center = worldToIso(tc.x + tc.footprintWidth / 2, tc.y + tc.footprintHeight / 2);
  const context = { playerPaused: false, halted: false };
  const drawTestFrame = vi.fn();
  const view = {
    drawTestFrame,
    getFrameHalt: () => context.halted ? { message: 'stopped' } : null,
    getDisplayedProjection: () => bridge.getRenderState().entities,
    getCameraState: () => ({
      width: 800, height: 600, zoom: 1, viewX: center.x - 400, viewY: center.y - 300,
      viewWidth: 800, viewHeight: 600,
    }),
    getSimulationSpeed: () => 1.7,
    getWorldRendererState: () => ({
      metrics: { drawCalls: 73, triangles: 125211 },
      models: { actors: 15, scenery: 19, silhouettes: 2, memory: 4, preview: 0 },
    }),
    armedGroundOrder: () => null,
    syncFromBridge: vi.fn(),
  };
  const dispose = installBrowserTestApi(window, () => bridge, view as unknown as AoeVoxelGameView, {
    isPaused: () => context.playerPaused,
    replay: {
      getReplayMode: () => 'live',
      getReplayCurrentTick: () => 0,
      openReplayLoadDialog: () => undefined,
      seedPriorSession: async () => undefined,
    },
    getRecording: () => ({} as never),
  });
  cleanups.push(dispose);
  return {
    api: window.__AOE2_TEST__!, bridge, tc, context, dispose, drawTestFrame,
    swap: () => { bridge = createSimulationBridge('aoe2-prototype'); return bridge; },
  };
}

describe('browser game hooks', () => {
  it('steps simulation milliseconds, keeps fractional ticks and restores only its own pause', () => {
    const { bridge, api, context, drawTestFrame } = install();
    api.setPaused(true);
    const before = bridge.world.tick;
    for (let i = 0; i < 6; i++) window.advanceTime!(1000 / 60);
    expect(bridge.world.tick).toBe(before + 1);
    expect(drawTestFrame).toHaveBeenCalledTimes(6);
    expect(window.advanceTime!(400)).toEqual({ stepsRequested: 1, stepsRun: 1, ticksAdvanced: 4, refusedBecause: null });
    expect(bridge.world.tick).toBe(before + 5);
    expect(bridge.step(100).refusedBecause).toBe('paused');
    context.playerPaused = true;
    expect(window.advanceTime!(100).refusedBecause).toBe('paused');
    expect(bridge.world.tick).toBe(before + 5);
    context.playerPaused = false;
    context.halted = true;
    expect(window.advanceTime!(100).refusedBecause).toBe('halted');
    expect(bridge.world.tick).toBe(before + 5);
  });

  it('leaves invalid or empty steps inert, and held hook references follow the new bridge', () => {
    const { bridge, swap, drawTestFrame } = install();
    const advance = window.advanceTime!;
    const text = window.render_game_to_text!;
    for (const ms of [-1, 0, NaN, Infinity, Number.MAX_VALUE]) {
      expect(advance(ms).stepsRequested).toBe(0);
    }
    expect(drawTestFrame).not.toHaveBeenCalled();
    window.__AOE2_TEST__!.setPaused(true);
    const oldTick = bridge.world.tick;
    const next = swap();
    const nextTick = next.world.tick;
    expect(advance(200).ticksAdvanced).toBe(2);
    expect(bridge.world.tick).toBe(oldTick);
    expect(JSON.parse(text())).toMatchObject({ tick: nextTick + 2, paused: false });
    expect(next.step(100).ticks).toBe(1);
  });

  it('uses the visible projection and HUD alone and returns usable cell and canvas positions', () => {
    const { bridge, tc, api } = install();
    const hidden = bridge.getEconomyState().buildings.find((building) => building.owner === 2)!;
    expect(hidden).toBeDefined();
    expect(api.selectEntityAtCell(tc.x, tc.y)).toBe(true);
    expect(api.getSelectionState().selectedEntityId).toBe(tc.id);
    const digest = stateDigest(bridge.world.serialize());
    const economy = vi.spyOn(bridge, 'getEconomyState');
    const debug = vi.spyOn(bridge, 'getDebugSnapshot');
    const raw = window.render_game_to_text!();
    const text = JSON.parse(raw);
    expect(economy).not.toHaveBeenCalled();
    expect(debug).not.toHaveBeenCalled();
    expect(stateDigest(bridge.world.serialize())).toBe(digest);
    expect(text.coordinates).toMatch(/top.*x.*down-right.*y.*down-left/i);
    expect(text).toMatchObject({
      mode: 'live', paused: false, tick: bridge.world.tick,
      player: { resources: bridge.getHudState().playerResources },
      selected: { id: tc.id, type: 'town-center', x: tc.x, y: tc.y },
      visuals: { actors: 15, scenery: 19, silhouettes: 2, memory: 4, preview: 0, drawCalls: 73, triangles: 125211 },
    });
    expect(text.entities).toContainEqual(expect.objectContaining({ id: tc.id, screenX: 400, screenY: 300 }));
    expect(text.entities).not.toContainEqual(expect.objectContaining({ id: hidden.id }));
    expect(text.entities.length).toBeLessThanOrEqual(32);
    expect(raw.length).toBeLessThan(8000);
    api.setPaused(true);
    expect(JSON.parse(window.render_game_to_text!()).paused).toBe(true);
  });

  it('drops remembered, offscreen and tile entries and a stale selection from a different fog owner', () => {
    const { bridge, tc } = install();
    const state = bridge.getRenderState();
    const ghost = { ...tc, id: 81001, isMemory: true };
    const outside = { ...tc, id: 81002, x: tc.x + 1000 };
    const tile = { ...tc, id: 81003, kind: 'tile' as const };
    vi.spyOn(bridge, 'getRenderState').mockReturnValue({ ...state, entities: [ghost, outside, tile] });
    vi.spyOn(bridge, 'getSelectionState').mockReturnValue({
      ...bridge.getSelectionState(), selectedEntityId: ghost.id, selectedEntityIds: [ghost.id], selectedCount: 1,
      inventory: 'MUST NOT LEAK',
    });
    const raw = window.render_game_to_text!();
    expect(raw).not.toContain('MUST NOT LEAK');
    expect(JSON.parse(raw)).toMatchObject({ selected: null, entities: [] });
  });

  it('uninstalls both hooks with the API, including older instances torn down out of order', () => {
    const prior = vi.fn();
    window.advanceTime = prior;
    const first = install();
    const firstText = window.render_game_to_text!;
    const second = install();
    const secondText = window.render_game_to_text!;
    expect(firstText).toBeTypeOf('function');
    expect(secondText).not.toBe(firstText);
    first.dispose();
    expect(window.render_game_to_text).toBe(secondText);
    expect(window.advanceTime).not.toBe(prior);
    second.dispose();
    expect(window.advanceTime).toBe(prior);
    expect(window.render_game_to_text).toBeUndefined();
    expect(window.__AOE2_TEST__).toBeUndefined();
  });

  it('restores a still-live earlier instance without overwriting an externally replaced hook', () => {
    const first = install();
    const firstAdvance = window.advanceTime;
    expect(firstAdvance).toBeTypeOf('function');
    const second = install();
    const external = () => 'external';
    window.render_game_to_text = external;
    second.dispose();
    expect(window.advanceTime).toBe(firstAdvance);
    first.dispose();
    expect(window.advanceTime).toBeUndefined();
    expect(window.render_game_to_text).toBe(external);
  });
});
