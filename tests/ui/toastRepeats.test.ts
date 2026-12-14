// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createToastController, showCommandRejections } from '../../src/ui/hud/toast';

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('folds only matching refusals and restarts the lifetime from the last click', () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  const { showToast } = createToastController(box);
  const busy = 'Building site obstructed.';
  showToast(busy);
  vi.advanceTimersByTime(2000);
  const queued = [busy, 'Not enough gold.', busy];
  showCommandRejections({ consumeCommandRejection: () => queued.shift() ?? null }, showToast);
  const rows = () => [...box.querySelectorAll<HTMLElement>('[data-hud="toast"]')];
  expect(queued).toHaveLength(0);
  expect(rows().map(el => el.textContent)).toEqual(['Not enough gold.', busy]);
  expect(rows().map(el => el.dataset.hudToastCount)).toEqual([undefined, '3']);
  vi.advanceTimersByTime(700);
  expect(rows().map(el => el.dataset.hudToastActive)).toEqual(['true', 'true']);
  vi.advanceTimersByTime(2000);
  expect(rows()).toHaveLength(0);
  showToast(busy);
  expect(rows()[0]!.dataset.hudToastCount).toBeUndefined();
});

it('retains separate warning ticks and successes, even when the words match', () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  const { showToast } = createToastController(box);
  showToast('Same');
  showToast('Same', { kind: 'alert', hitTick: 9 });
  showToast('Same', { kind: 'success' });
  showToast('Same', { kind: 'alert', hitTick: 209 });
  showToast('Same');
  expect(box.children).toHaveLength(4);
  vi.advanceTimersByTime(2700);
  expect([...box.children].map(x => x.getAttribute('data-hud-toast-hit-tick'))).toEqual(['9', '209']);
  vi.advanceTimersByTime(2600);
  expect(box.children).toHaveLength(0);
});

it('drops warnings, fading results and repeat counts at a world change', () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  const stream = createToastController(box);
  stream.showToast('Previous save', { kind: 'success' });
  vi.advanceTimersByTime(2450);
  stream.showToast('Incoming', { kind: 'alert', hitTick: 423 });
  stream.showToast('Busy');
  stream.showToast('Busy');
  expect(box.children).toHaveLength(3);
  stream.clear();
  expect(box.children).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
  stream.showToast('Busy');
  expect(box.firstElementChild?.hasAttribute('data-hud-toast-count')).toBe(false);
  expect(createToastController(null).clear).not.toThrow();
});
