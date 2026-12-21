// @vitest-environment jsdom
// Controlled animation frames, real camera and presentation, no WebGL. The
// browser spec covers rendered counters and real keyboard controls.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AoeVoxelGameView } from '../../src/app/AoeVoxelGameView';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { installBrowserTestApi } from '../../src/app/bootstrap/browserTestApi';

const repaint = vi.hoisted(() => vi.fn());
vi.mock('../../src/rendering/voxel/AoeVoxelWorldRenderer', () => ({
  AoeVoxelWorldRenderer: class {
    readonly canvas = document.createElement('canvas');
    requestFrame = repaint;
    frame(): void {}
    state() { return { groundTier: 'blend', models: {}, metrics: {} }; }
    present(): void {}
    dispose(): void {}
  },
}));

let view: AoeVoxelGameView;
let disposeApi: (() => void) | undefined;
afterEach(() => {
  disposeApi?.();
  view?.destroy();
  vi.restoreAllMocks();
});

function install(bridge: ReturnType<typeof createSimulationBridge>) {
  disposeApi = installBrowserTestApi(window, () => bridge, view, {
    replay: {
      getReplayMode: () => 'live', getReplayCurrentTick: () => 0,
      openReplayLoadDialog: () => undefined, seedPriorSession: async () => undefined,
    },
    getRecording: () => ({} as never),
  });
  return window.__AOE2_TEST__!;
}

describe('scheduled world frames', () => {
  it('reports a moving villager at the displayed position between simulation ticks', () => {
    const bridge = createSimulationBridge('aoe2-prototype');
    view = new AoeVoxelGameView({ bridge, host: document.createElement('div') });
    const api = install(bridge);
    api.setPaused(true);
    expect(api.selectEntityAtCell(6, 8)).toBe(true);
    const id = api.getSelectionState().selectedEntityId!;
    expect(api.issueMoveCommand(15, 15)).toBe(true);
    for (const ms of [100, 200, 150]) window.advanceTime!(ms);
    const shown = view.getDisplayedEntities().find((e) => e.id === id)!;
    const projected = api.getRenderState().entities.find((e) => e.id === id)!;
    expect(Math.hypot(shown.x - projected.x, shown.y - projected.y)).toBeGreaterThan(0.01);
    const state = JSON.parse(window.render_game_to_text!());
    const visible = state.entities.find((entity: { id: number }) => entity.id === id);
    for (const row of [state.selected, visible]) {
      expect(row.x).toBeCloseTo(shown.x, 2);
      expect(row.y).toBeCloseTo(shown.y, 2);
    }
  });

  it('counts unclamped intervals, keeps input active and ignores explicitly driven draws', () => {
    const queue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => queue.push(callback));
    const draw = (ms: number) => {
      expect(queue).toHaveLength(1);
      queue.shift()!(ms);
      expect(view.getFrameHalt()).toBeNull();
    };
    const bridge = createSimulationBridge('aoe2-prototype');
    const step = vi.spyOn(bridge, 'step');
    view = new AoeVoxelGameView({
      bridge, host: document.createElement('div'), simulationSpeedMultiplier: 1.7,
    });
    view.start();
    view.centerCameraOnWorldPosition(30, 18);
    const cameraX = () => view.getCameraState()!.viewX;
    const initial = cameraX();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    draw(1000);
    expect(view.getFrameTiming()).toBeNull();
    draw(1016);
    expect(cameraX()).toBeCloseTo(initial + 5.6);
    expect(step).toHaveBeenLastCalledWith(16 * 1.7);

    install(bridge);
    const rate = { samples: 1, fps: 62.5, p95Ms: 16 };
    expect(view.getFrameTiming()).toEqual(rate);
    expect(window.advanceTime!(100).ticksAdvanced).toBe(1);
    expect(view.getFrameTiming()).toEqual(rate);
    expect(cameraX()).toBeCloseTo(initial + 5.6 + 35);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    draw(1032);
    expect(cameraX()).toBeCloseTo(initial + 5.6 + 35);
    expect(step).toHaveBeenLastCalledWith(16 * 1.7);
    draw(1432);
    expect(step).toHaveBeenLastCalledWith(250 * 1.7);
    expect(view.getFrameTiming()).toEqual({ samples: 3, fps: 3000 / 432, p95Ms: 400 });

    repaint.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(repaint).toHaveBeenCalledOnce();
    draw(9_000);
    expect(step).toHaveBeenLastCalledWith(0);
    expect(view.getFrameTiming()).toBeNull();
    draw(9_016);
    expect(view.getFrameTiming()).toEqual(rate);
  });
});
