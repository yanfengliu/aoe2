// The idle villager bell (v0.3.103): AoE2's little button that answers "who
// is standing around?". Anchored bottom-left ABOVE the bottom bar: its
// `bottom` is measured from the bar's top edge every frame, because the bar's
// height depends on what is selected and on the viewport, and a fixed viewport
// offset (`bottom:190px`) put the bell ON the bar, over its SELECTION label,
// whenever a villager was selected (defect register 2026-09-02). Always in the
// DOM (the countdown-chip rule — appearing elements must never reflow the
// HUD): it dims to near-invisible at zero and wakes with the count. Click =
// select the next idle villager round-robin and centre the camera on them; the
// '.' hotkey does the same. Shift takes every idle villager in place.

import { workerBust } from './icons/shortcutArt';

export interface IdleVillagerBellDeps {
  countIdleVillagers: () => number;
  select: (all: boolean) => void;
}

export interface IdleVillagerBell {
  mount(root: HTMLElement): void;
  dispose(): void;
}

const IDLE_BELL_BAR_GAP_PX = 8;
// Where the bell sits when the mount root has no bottom bar to anchor to.
const FALLBACK_BOTTOM = '190px';

export function createIdleVillagerBell(deps: IdleVillagerBellDeps): IdleVillagerBell {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.hud = 'idle-villager-bell';
  button.className = 'hud-shortcut';
  button.style.bottom = FALLBACK_BOTTOM;
  button.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
    ${workerBust}
  </svg><span class="hud-idle-label">Idle villagers</span><span data-idle-count>0</span>`;
  const count = button.querySelector('[data-idle-count]') as HTMLElement;

  let rafHandle: number | null = null;
  let lastShown = -1;
  let bar: HTMLElement | null = null;
  let lastBottom = FALLBACK_BOTTOM;
  // The bottom bar (command panel + minimap) is the anchor: `bottom` is the
  // distance from the root's bottom edge up to the bar's top edge, plus the
  // gap. Written only when it changes, so a still frame costs one rect read.
  function reposition(): void {
    const root = button.parentElement;
    if (!root) return;
    // Looked up lazily, and again if the HUD was rebuilt under a detached one.
    if (!bar?.isConnected) bar = root.querySelector<HTMLElement>('.hud-bottom');
    if (!bar) return;
    const bottom = `${Math.round(root.getBoundingClientRect().bottom - bar.getBoundingClientRect().top) + IDLE_BELL_BAR_GAP_PX}px`;
    if (bottom !== lastBottom) {
      lastBottom = bottom;
      button.style.bottom = bottom;
    }
  }
  function refresh(): void {
    reposition();
    const idle = deps.countIdleVillagers();
    if (idle !== lastShown) {
      lastShown = idle;
      count.textContent = String(idle);
      const label = `${idle} idle villager${idle === 1 ? '' : 's'}`;
      button.setAttribute('aria-description', label);
      button.disabled = idle === 0;
      button.setAttribute('aria-label', idle ? 'Idle villagers, select next' : 'Idle villagers');
      if (idle) {
        button.dataset.key = '.';
        button.setAttribute('aria-keyshortcuts', '. Shift+.');
        button.dataset.tooltip = `${label}\nClick to find the next villager.\nShift-click or Shift+Period selects all.`;
      } else {
        delete button.dataset.key;
        button.removeAttribute('aria-keyshortcuts');
        button.dataset.tooltip = 'No idle villagers';
      }
    }
    rafHandle = requestAnimationFrame(refresh);
  }

  button.addEventListener('click', event => deps.select(event.shiftKey));

  return {
    mount(root: HTMLElement): void {
      root.appendChild(button);
      rafHandle = requestAnimationFrame(refresh);
    },
    dispose(): void {
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
      button.remove();
    },
  };
}
