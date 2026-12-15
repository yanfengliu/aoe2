// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import {
  createVoxelCameraController,
  type VoxelPointerState,
} from '../../src/input/voxelCameraController';
import { isoToWorld } from '../../src/rendering/isometricProjection';

function harness() {
  const canvas = document.createElement('canvas');
  Object.defineProperties(canvas, {
    clientWidth: { configurable: true, value: 800 },
    clientHeight: { configurable: true, value: 600 },
  });
  canvas.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 800,
    bottom: 600,
    width: 800,
    height: 600,
    toJSON: () => ({}),
  });
  document.body.append(canvas);
  const keys = new Set<string>();
  let pointer: VoxelPointerState = { x: 400, y: 300, hasMoved: false, isDown: false };
  const controller = createVoxelCameraController({
    canvas,
    mapWidth: 60,
    mapHeight: 36,
    getPressedKeys: () => keys,
    getPointerState: () => pointer,
    isDragSelecting: () => false,
    isMiddleDragging: () => false,
  });
  controller.resize(800, 600);
  return {
    controller,
    keys,
    setPointer(next: VoxelPointerState) {
      pointer = next;
    },
  };
}

describe('voxel camera controller', () => {
  it('boots at the DE default framing zoom (spec §9.4: base + resource ring on screen)', () => {
    const { controller } = harness();
    // 1.2 of the 0.7–2.4 wheel range (v0.3.158). 2.0 filled half the screen
    // with the Town Center alone. A default-sized map must not clamp it.
    expect(controller.initialZoom).toBe(1.2);
    expect(controller.getState().zoom).toBe(1.2);
  });

  it.each([
    [1280, 720, 1.2],
    [1366, 768, 1.2],
    [1920, 1080, 1.6875],
    [2560, 1440, 2],
    [3440, 720, 1.2],
    [980, 1440, 1.2],
  ])('frames the opening village and its surroundings at %dx%d', (width, height, expected) => {
    const { controller } = harness();
    controller.resize(width, height);
    controller.setZoom(controller.initialZoom);
    controller.centerOnWorldPosition(10, 10);
    const { viewX, viewY, viewWidth, viewHeight, zoom } = controller.getState();
    expect(zoom).toBeCloseTo(expected);
    expect(zoom).toBeLessThan(controller.maxZoom);
    // The starting ring spans roughly 760 x 460 iso pixels. Neither a tall
    // panel nor an ultrawide monitor can spend pixels the other axis lacks.
    expect(viewX).toBeLessThan(-380);
    expect(viewX + viewWidth).toBeGreaterThan(380);
    expect(viewY).toBeLessThan(90);
    expect(viewY + viewHeight).toBeGreaterThan(550);
    if (width >= 1280 && width / height <= 2) {
      expect((320 - viewY) / viewHeight).toBeGreaterThan(0.42);
    }
  });

  it('keeps the chosen footprint when the map edge temporarily prevents centring it', () => {
    const { controller } = harness();
    controller.resize(1920, 1080);
    controller.setZoom(1.2);
    controller.centerOnWorldPosition(10, 10);
    expect(controller.getState().viewY).toBe(0);
    controller.update(1_000, 16);
    controller.setZoom(2.4);
    expect(controller.screenToIso(960, 540)).toEqual({ x: 0, y: 320 });
    controller.setZoom(1.2);
    controller.resize(1280, 720);
    expect(controller.screenToIso(640, 360)).toEqual({ x: 0, y: 320 });
  });

  it('starts a pan at the visible edge and releases focus on only the axis the player moves', () => {
    const { controller, keys } = harness();
    controller.resize(1920, 1080);
    controller.centerOnWorldPosition(10, 10);
    controller.panByMiddleDrag(-60, 0);
    controller.setZoom(2.4);
    expect(controller.screenToIso(960, 540)).toEqual({ x: 50, y: 320 });

    controller.setZoom(1.2);
    keys.add('ArrowDown');
    controller.update(1_000, 100);
    keys.clear();
    expect(controller.getState().viewY).toBeCloseTo(35);
    controller.setZoom(2.4);
    expect(controller.screenToIso(960, 540)).toEqual({ x: 50, y: 485 });
    controller.panByMiddleDrag(0, 10_000);
    controller.panByMiddleDrag(0, -24);
    expect(controller.getState().viewY).toBeCloseTo(10);
  });

  it('round-trips a centered world cell through screen and iso coordinates', () => {
    const { controller } = harness();
    controller.centerOnWorldPosition(10.5, 12.5);

    expect(controller.getScreenPointForCell(10, 12)).toEqual({ x: 400, y: 300 });
    const iso = controller.screenToIso(400, 300);
    const world = isoToWorld(iso.x, iso.y);
    expect(world.cellX).toBeCloseTo(10.5);
    expect(world.cellY).toBeCloseTo(12.5);
  });

  it('uses injected key state and elapsed time for deterministic panning', () => {
    const { controller, keys } = harness();
    controller.centerOnWorldPosition(30, 18);
    const before = controller.getState();

    // DE scrolls with the arrow keys alone (hotkeys.json SCROLL_HOTKEYS); until
    // work 142 M2a this case held D, which is now a command-card key.
    keys.add('ArrowRight');
    controller.update(1_000, 250);
    keys.clear();

    expect(controller.getState().scrollX).toBeGreaterThan(before.scrollX + 40);
  });

  it('never pans on W, A, S or D: DE gives them to the command card', () => {
    // One key at a time: held together, W and S (and A and D) would cancel
    // and pass even if each still panned (review round 3).
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      const { controller, keys } = harness();
      controller.centerOnWorldPosition(30, 18);
      const before = controller.getState();
      keys.add(code);
      controller.update(1_000, 250);
      keys.clear();
      expect(controller.getState(), code).toEqual(before);
    }
  });

  it('clamps zoom and middle-drag panning to the playable world', () => {
    const { controller } = harness();
    controller.centerOnWorldPosition(30, 18);
    controller.setZoom(Number.POSITIVE_INFINITY);
    expect(controller.getState().zoom).toBe(controller.maxZoom);

    const before = controller.getState();
    controller.panByMiddleDrag(80, -40);
    const after = controller.getState();
    expect(after.scrollX).toBeLessThan(before.scrollX);
    expect(after.scrollY).toBeGreaterThan(before.scrollY);

    controller.setZoom(0);
    expect(controller.getState().zoom).toBeGreaterThanOrEqual(controller.minimumBaseZoom);
  });
});
