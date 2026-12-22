// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { registerEscapeLayerHotkey } from '../../src/app/bootstrap/escapeLayers';

// Press Escape before a renderer frame can replace the live selection.
// Slow software renderers can display the replay bar ahead of that frame.
function openViewer() {
  const replay = { mode: 'replay', exitReplay: vi.fn() };
  const keys = { isOpen: () => true, dismiss: vi.fn() };
  const menu = { open: false };
  const stack = registerEscapeLayerHotkey({
    hotkeyRegistry: { register() {} },
    hudController: {
      buildShortcuts: keys,
      isMatchResultOpen: () => false, dismissMatchResult() {},
      isGameMenuOpen: () => menu.open,
      closeGameMenu: () => { menu.open = false; }, toggleGameMenu() {},
    },
    referencePanels: { isAnyOpen: () => false, closeAll() {} },
    replayController: replay,
    getBridge: () => ({
      getSelectionState: () => ({ placementMode: null }),
      getSelectedEntityRefs: () => [],
      select() {},
    }),
    view: { armedGroundOrder: () => null, cancelGroundOrder() {} },
  });
  return { replay, keys, menu, stack };
}

it('exits the replay even when the last live build page is still painted', () => {
  const { replay, keys, stack } = openViewer();
  expect(stack.handleEscape()).toBe('replay');
  expect(replay.exitReplay).toHaveBeenCalledOnce();
  expect(keys.dismiss).not.toHaveBeenCalled();
});

it('keeps an open menu above the viewer and live shortcuts above play', () => {
  const { replay, keys, menu, stack } = openViewer();
  menu.open = true;
  expect(stack.handleEscape()).toBe('game-menu');
  expect(menu.open).toBe(false);
  expect(replay.exitReplay).not.toHaveBeenCalled();
  replay.mode = 'live';
  expect(stack.handleEscape()).toBe('build-shortcuts');
  expect(keys.dismiss).toHaveBeenCalledOnce();
});
