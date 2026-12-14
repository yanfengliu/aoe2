// Slice 11: lightweight toast stream. Command rejections from the
// simulation bridge + FU5 save/load outcomes flow through `showToast()`,
// which creates a DOM element inside `toastContainer` and fades it out
// after a short lifetime. The controller leaves layout / styling to
// `hud.css`.
//
// v0.3.229: an ALERT toast is the attack warning's words. It is styled to
// stand apart from a rejection (`data-hud-toast-kind="alert"`) and stays up
// longer, because it is news the player did not ask for rather than the
// answer to a click they just made.
//
// An alert also carries the simulation tick of the blow it announces, as
// `data-hud-toast-hit-tick`. The page draws the words up to a frame of ticks
// after that blow, so the tick it is at by then is not the tick the horn's
// throttle counts from: a spec that stamped each alert with the page's tick
// read 199 between two horns that were exactly 200 ticks apart (defect
// register 2026-09-24).

import { playerFacingRejection } from './placementRefusalCopy';

const TOAST_LIFETIME_MS = 2400;
const ALERT_TOAST_LIFETIME_MS = 5000;
const TOAST_FADE_MS = 240;

export interface ToastOptions {
  kind?: 'alert' | 'success';
  /** An alert's blow: the simulation tick the words announce. */
  hitTick?: number;
}

export interface ToastHandle {
  showToast(text: string, options?: ToastOptions): void;
  clear(): void;
}

export function createToastController(
  toastContainer: HTMLElement | null,
): ToastHandle {
  if (!toastContainer) {
    return { showToast: () => {}, clear: () => {} };
  }

  // Each refusal still reaches the polite live region. Replace an
  // identical active answer, preserving distinct messages and hit ticks.
  const answers = new Map<string, { row: HTMLElement; count: number }>();
  const timers = new Map<HTMLElement, number>();

  function clear(): void {
    for (const [row, timer] of timers) {
      window.clearTimeout(timer);
      row.remove();
    }
    timers.clear();
    answers.clear();
  }

  function showToast(text: string, options: ToastOptions = {}): void {
    if (!toastContainer || text.trim().length === 0) {
      return;
    }
    const el = document.createElement('div');
    el.className = 'hud-toast';
    el.dataset.hud = 'toast';
    if (options.kind) el.dataset.hudToastKind = options.kind;
    if (options.hitTick !== undefined) el.dataset.hudToastHitTick = String(options.hitTick);
    el.textContent = text;
    const group = options.kind === undefined && options.hitTick === undefined;
    const previous = group ? answers.get(text) : undefined;
    const count = (previous?.count ?? 0) + 1;
    if (previous) {
      window.clearTimeout(timers.get(previous.row));
      timers.delete(previous.row);
      previous.row.remove();
      el.dataset.hudToastCount = String(count);
    }
    toastContainer.appendChild(el);
    // Show a repeated response immediately, even during a burst of clicks.
    if (!previous) void el.offsetWidth;
    el.dataset.hudToastActive = 'true';
    const timer = window.setTimeout(() => {
      if (group) answers.delete(text);
      el.dataset.hudToastActive = 'false';
      timers.set(el, window.setTimeout(() => {
        timers.delete(el);
        el.remove();
      }, TOAST_FADE_MS));
    }, options.kind === 'alert' ? ALERT_TOAST_LIFETIME_MS : TOAST_LIFETIME_MS);
    timers.set(el, timer);
    if (group) answers.set(text, { row: el, count });
  }

  return { showToast, clear };
}

/** Drains the bridge's refusals into toasts, each as the player reads it: a
 *  placement's as its one short sentence (placementRefusalCopy.ts), any other
 *  as the simulation wrote it. Consume every reason in order even when
 *  the same on-screen answer gets a repeat count. */
export function showCommandRejections(
  bridge: { consumeCommandRejection(): string | null },
  showToast: ToastHandle['showToast'],
): void {
  for (let reason = bridge.consumeCommandRejection(); reason !== null; reason = bridge.consumeCommandRejection()) {
    showToast(playerFacingRejection(reason));
  }
}
