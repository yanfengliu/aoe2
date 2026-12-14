// @vitest-environment jsdom
// F2 contract and read costs with a controlled clock. Real layout and renderer
// counters are checked in the browser, not by this DOM.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDebugOverlayController, type DebugOverlayHandle } from '../../src/ui/hud/debugOverlay';
import type { HudState, RenderState, SelectionState, SimulationDebugSnapshot } from '../../src/game/simulation/types';

const hud = { tick: 42, fpsTarget: 10, visibleEntities: 120, tickDurationMs: 0, entityCount: 0 } as HudState;
const selection = { selectedEntityIds: [3, 6] } as SelectionState;
function snapshot(): SimulationDebugSnapshot {
  return {
    tick: 42, entityCount: 456, tickDurationMs: 2.718,
    pendingHumanCommands: 4, pendingSystemCommands: 7,
    unitPaths: [], aiSummaries: [], coarseVsFine: [],
  };
}
function presentation() {
  return {
    timing: { samples: 120, fps: 59.92, p95Ms: 20.38 },
    renderer: {
      metrics: { state: 'running', drawCalls: 81, triangles: 353422 },
      models: { actors: 18, scenery: 112, silhouettes: 3, memory: 5, preview: 1 },
    },
    replay: { playing: false, fogOwner: 2 },
  };
}
let overlay: DebugOverlayHandle;
afterEach(() => { overlay.destroy(); });

describe('F2 diagnostics', () => {
  it('refreshes focus once per projection, including a new perspective at the same tick', () => {
    const node = document.createElement('div');
    overlay = createDebugOverlayController(node);
    overlay.cycleMode();
    overlay.cycleMode();
    const unit = { ...selection, selectedKind: 'unit', selectedCount: 2 } as SelectionState;
    const frame = {
      tick: 42, frame: { tick: 42, playerId: 1 },
      entities: [3, 6].map(id => ({ id, owner: 1, kind: 'unit', isMemory: false })),
    } as RenderState;
    const getSnapshot = vi.fn(snapshot);
    for (let i = 0; i < 50; i++) overlay.render(hud, unit, frame, getSnapshot, i);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(getSnapshot).toHaveBeenLastCalledWith({ unitId: 3, render: frame });
    overlay.render(hud, unit, { ...frame }, getSnapshot, 55);
    expect(getSnapshot).toHaveBeenCalledTimes(2);
    overlay.render(hud, { ...unit, selectedEntityIds: [6] }, frame, getSnapshot, 60);
    expect(getSnapshot).toHaveBeenLastCalledWith({ unitId: 6, render: frame });
    overlay.render(hud, { ...selection, selectedEntityIds: [] }, frame, getSnapshot, 64);
    expect(getSnapshot).toHaveBeenCalledTimes(4);
    expect(getSnapshot).toHaveBeenLastCalledWith(undefined);
    expect(node.querySelector('.traffic-grid')).toBeNull();
  });

  it('reads the paths and performance on demand, never for off, selection or fog', () => {
    const element = document.createElement('div');
    const getSnapshot = vi.fn(snapshot);
    const getPerformance = vi.fn(presentation);
    overlay = createDebugOverlayController(element, getPerformance);
    const render = (now: number) => overlay.render(hud, selection, null, getSnapshot, now);
    render(0);
    expect(overlay.cycleMode()).toBe('selection-bounds');
    render(16);
    expect(element.textContent).toContain('Selected: 2');
    expect(getSnapshot).not.toHaveBeenCalled();
    expect(overlay.cycleMode()).toBe('pathing');
    render(32);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(overlay.cycleMode()).toBe('fog-state');
    render(48);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(overlay.cycleMode()).toBe('ai-state');
    render(64);
    expect(getSnapshot).toHaveBeenCalledTimes(2);
    expect(getPerformance).not.toHaveBeenCalled();
    expect(overlay.cycleMode()).toBe('perf');
    for (let i = 0; i < 250; i++) render(80 + i);
    expect(getSnapshot).toHaveBeenCalledTimes(3);
    expect(getPerformance).toHaveBeenCalledTimes(1);
    render(330);
    expect(getSnapshot).toHaveBeenCalledTimes(4);
    expect(getPerformance).toHaveBeenCalledTimes(2);
    expect(overlay.cycleMode()).toBe('coarse-vs-fine');
    render(331);
    expect(element.textContent).toContain('Units tracked: 0');
    expect(overlay.cycleMode()).toBe('off');
    render(332);
    expect(element.textContent).toBe('');
    expect(getPerformance).toHaveBeenCalledTimes(2);
  });

  it('shows actual frame timing, submitted models, drawn workload and current replay status', () => {
    const element = document.createElement('div');
    const data = presentation();
    overlay = createDebugOverlayController(element, () => data);
    for (let i = 0; i < 5; i++) overlay.cycleMode();
    overlay.render(hud, selection, null, snapshot, 0);
    for (const field of [
      'Replay paused', 'P2', 'FPS 59.9', 'p95 20.4 ms', '120 frames',
      'Draw calls 81', 'Triangles 353422', 'Actors 18', 'Scenery 112',
      'Silhouettes 3', 'Memory 5', 'Preview 1',
      'Tick 42', '2.72 ms', 'Entities 456', 'Projected 120',
      'Player 4', 'System 7',
    ]) expect(element.textContent).toContain(field);
    data.replay.playing = true;
    data.renderer.metrics.state = 'lost';
    overlay.render(hud, selection, null, snapshot, 250);
    expect(element.textContent).toContain('Replay playing');
    expect(element.textContent).toContain('lost');
    expect(element.textContent).not.toContain('FPS 59.9');
  });
});
