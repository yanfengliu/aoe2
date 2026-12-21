// @vitest-environment jsdom
// Exercises the HUD's redraw decision with live projections. Drawing and
// fog are checked separately by minimapLayers.test and minimap.test.
import { afterEach, expect, it, vi } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createHudController } from '../../src/ui/hud/createHudController';
import * as minimap from '../../src/ui/hud/minimap';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function testHud() {
  let update!: FrameRequestCallback;
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { update = fn; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const paint = vi.spyOn(minimap, 'drawMinimap').mockImplementation(() => {});
  const root = document.createElement('div');
  document.body.appendChild(root);
  const view: minimap.MinimapCameraState = {
    scrollX: 2, scrollY: 3, width: 800, height: 600, zoom: 1,
    viewWidth: 800, viewHeight: 600, viewX: 0, viewY: 0, viewCorners: [],
  };
  const game = { bridge: createSimulationBridge('aoe2-prototype') };
  const controller = createHudController(root, {
    ...game.bridge,
    gatherPoint: { active: () => false, press: vi.fn() },
    unitOrders: { active: () => null, press: vi.fn() },
    getHudState: () => game.bridge.getHudState(),
    getRenderState: () => game.bridge.getRenderState(),
    getSelectionState: () => game.bridge.getSelectionState(),
    getCameraState: () => view,
  } as unknown as Parameters<typeof createHudController>[1]);
  return { game, view, root, paint, controller, draw: () => update(0) };
}

it('repaints a replacement projection at the same tick and then skips unchanged frames', () => {
  const { game, draw, paint, controller } = testHud();
  try {
    draw();
    const first = game.bridge.getRenderState();
    game.bridge.step(30);
    draw();
    expect(game.bridge.getRenderState()).toBe(first);
    expect(paint).toHaveBeenCalledTimes(1);
    game.bridge = createSimulationBridge('islands');
    game.bridge.setPaused(true);
    const next = game.bridge.getRenderState();
    expect(next.tick).toBe(first.tick);
    expect(next.frame!.playerId).toBe(first.frame!.playerId);
    expect(next.frame!.seed).not.toBe(first.frame!.seed);
    draw();
    expect(paint).toHaveBeenCalledTimes(2);
    expect(paint.mock.calls[1][1]).toBe(next);
    draw();
    draw();
    expect(paint).toHaveBeenCalledTimes(2);
  } finally {
    controller.destroy();
  }
});

it('updates the viewport on a resize alone, and redraws a resized backing', () => {
  const { view, root, draw, paint, controller } = testHud();
  try {
    draw();
    view.width = view.viewWidth = 920;
    draw();
    expect(paint).toHaveBeenCalledTimes(2);
    root.querySelector<HTMLCanvasElement>('[data-hud=minimap]')!.height += 2;
    draw();
    draw();
    expect(paint).toHaveBeenCalledTimes(3);
  } finally {
    controller.destroy();
  }
});
