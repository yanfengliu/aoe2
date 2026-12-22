import type { PopulationState, SelectionState } from '../../../game/simulation/types';
import { renderProductionQueue } from './productionQueue';
import { renderSelectionActivity } from './render';

// Repeat clicks while paused must keep the button, focus and pointer in
// place. Only the work line and forecast changed. Capacity or a change in
// affordability can still disable buttons via the full card signature.
export function refreshReservations(root: HTMLElement, state: SelectionState, population: PopulationState | null): void {
  const html = renderProductionQueue(state.queue, population, state.rallyPoint?.inside, state.pendingProduction, state.uncappedProduction);
  const old = root.querySelector(':scope > .hud-queue-list');
  if (old) old.outerHTML = html;
  else root.insertAdjacentHTML('beforeend', html);
  if (!state.queue.length) {
    const line = root.querySelector('[data-selection-activity]');
    const label = renderSelectionActivity(state);
    if (line) line.outerHTML = label;
    else root.querySelector('[data-selection-name]')?.insertAdjacentHTML('afterend', label);
  }
}
