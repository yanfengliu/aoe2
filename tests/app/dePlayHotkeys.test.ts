// @vitest-environment jsdom
// Register the live shortcuts before ReplayHotkeys, as createApp does.

import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { registerDePlayHotkeys } from '../../src/app/bootstrap/dePlayHotkeys';
import { createHotkeyRegistry } from '../../src/game/control/HotkeyRegistry';
import type { ReplayController } from '../../src/game/replay/ReplayController';
import { registerReplayHotkeys } from '../../src/game/replay/ReplayHotkeys';
import type { SimulationBridge } from '../../src/game/simulation/createSimulationBridge';

function setup(mode: 'live' | 'replay', commands = true) {
  const registry = createHotkeyRegistry();
  const view = {
    adjustSpeed: vi.fn(() => 1),
    centerCameraOnWorldPosition: vi.fn(),
    getCameraState: () => ({ zoom: 1.2, width: 1920, height: 1080 }),
    setCameraZoom: vi.fn((zoom: number) => zoom),
  };
  const metadata = { startTick: 3, endTick: 8 };
  let playing = false;
  const replayController = {
    mode,
    currentTick: metadata.startTick,
    bundleMetadata: metadata,
    bundle: { metadata, commands: commands ? [{ type: 'unit.move' }] : [] },
    onModeChange: () => vi.fn(),
    scrubTo: vi.fn(),
    exitReplay: vi.fn(),
    isPlaying: () => playing,
    play: vi.fn(() => { playing = true; }),
    pause: vi.fn(() => { playing = false; }),
  };
  const panel = { refresh: vi.fn(), toggleVisibility: vi.fn(), isVisible: () => true };
  const onSpeedChange = vi.fn();
  const bridgeRef = vi.fn(() => ({
    getSelectionState: () => ({ selectedEntityId: null }),
  }) as unknown as SimulationBridge);
  registerDePlayHotkeys({
    hotkeyRegistry: registry,
    view, bridgeRef, onSpeedChange,
    pauseControl: { isPaused: () => false, pause: vi.fn(), resume: vi.fn() },
    replayController,
    getLastHomeAttackPosition: () => ({ x: 10, y: 20 }),
  });
  const replay = registerReplayHotkeys({
    hotkeys: registry, controller: replayController as unknown as ReplayController, panel,
  });
  onTestFinished(() => {
    replay.dispose();
    registry.dispose();
  });
  return { view, replayController, panel, onSpeedChange, bridgeRef };
}

const press = (key: string, code = ''): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  return event;
};

describe('live shortcuts beside the replay viewer', () => {
  it('resets zoom for the current desktop size', () => {
    const { view } = setup('live');
    const event = new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true, bubbles: true });
    document.dispatchEvent(event);
    expect(view.setCameraZoom).toHaveBeenCalledWith(1.6875);
  });

  it("passes Home on to the replay's own Home in replay mode", () => {
    const { view, replayController } = setup('replay');
    expect(press('Home').defaultPrevented).toBe(true);
    expect(replayController.scrubTo).toHaveBeenCalledWith(3);
    expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
  });

  it('takes Home to the last raid and Space to the selection live', () => {
    const { view, replayController, bridgeRef } = setup('live');
    press('Home');
    expect(view.centerCameraOnWorldPosition).toHaveBeenCalledWith(10.5, 20.5);
    expect(replayController.scrubTo).not.toHaveBeenCalled();
    expect(press(' ').defaultPrevented).toBe(true);
    expect(bridgeRef).toHaveBeenCalledTimes(1);
    expect(replayController.play).not.toHaveBeenCalled();
  });

  it('plays and pauses with Space and refreshes the timeline on both presses', () => {
    const { replayController, panel, bridgeRef } = setup('replay');
    expect(press(' ').defaultPrevented).toBe(true);
    expect(replayController.play).toHaveBeenCalledTimes(1);
    expect(panel.refresh).toHaveBeenCalledTimes(1);
    expect(press(' ').defaultPrevented).toBe(true);
    expect(replayController.pause).toHaveBeenCalledTimes(1);
    expect(panel.refresh).toHaveBeenCalledTimes(2);
    expect(bridgeRef).not.toHaveBeenCalled();
  });

  it('keeps a recording without commands paused on Space', () => {
    const { replayController, panel } = setup('replay', false);
    expect(press(' ').defaultPrevented).toBe(true);
    expect(replayController.play).not.toHaveBeenCalled();
    expect(panel.refresh).toHaveBeenCalledTimes(1);
  });

  it('leaves live speed alone in replay', () => {
    const { view, onSpeedChange } = setup('replay');
    press('+', 'NumpadAdd');
    press('-', 'NumpadSubtract');
    expect(view.adjustSpeed).not.toHaveBeenCalled();
    expect(onSpeedChange).not.toHaveBeenCalled();
  });

  it('still changes speed on both numpad keys in live play', () => {
    const { view, onSpeedChange } = setup('live');
    press('+', 'NumpadAdd');
    press('-', 'NumpadSubtract');
    expect(view.adjustSpeed.mock.calls).toEqual([[1], [-1]]);
    expect(onSpeedChange).toHaveBeenCalledTimes(2);
  });
});
