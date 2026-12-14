import { createPauseControl, type PauseControl } from '../../game/control/PauseControl';
import type { BrowserTestBridge } from './browserTestApi';

/** The menu, annotation form and F3 can be active together. Each releases
 * only its own pause. Test stepping may bypass only the current world's
 * automation pause. Replay has a separate clock and restores live on exit. */
export function createLiveClock(bridge: () => BrowserTestBridge, isLive: () => boolean) {
  const testPauses = new WeakSet<BrowserTestBridge>();
  let loading: BrowserTestBridge | undefined;

  function sync() {
    if (isLive()) bridge().setPaused(isPaused() || testPauses.has(bridge()));
  }

  function owner(): PauseControl {
    const control = createPauseControl(() => ({ setPaused: sync }));
    return {
      isPaused: control.isPaused,
      pause: () => { if (isLive()) control.pause(); },
      resume: () => { if (isLive()) control.resume(); },
    };
  }

  const player = owner();
  const menu = owner();
  const annotation = owner();

  function isPaused() {
    return loading === bridge() || player.isPaused() || menu.isPaused() || annotation.isPaused();
  }

  return {
    player, menu, annotation, testPauses, isPaused,
    isLoading: () => loading !== undefined,
    holdForRecording(next: BrowserTestBridge) {
      next.setPaused(true);
      loading = next;
    },
    recordingReady(next: BrowserTestBridge) {
      if (loading !== next) return;
      loading = undefined;
      sync();
    },
  };
}
