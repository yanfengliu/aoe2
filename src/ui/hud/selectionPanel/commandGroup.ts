// One group of the command card (Orders, Train, Research...): its section
// markup, and the refusal sentence routed to each of its buttons. Split by
// role from selectionPanel.ts, which owns the panel's state and render loop.

import type { BuildableBuildingType, SelectionState } from '../../../game/simulation/types';
import { buildingCardKeyOf } from '../buildingCardKeys';
import { BUILD_PAGE_KEYS, unitCardKeyOf, usesBuildPageKeys, VILLAGER_BUILD_SLOTS } from '../commandCardKeys';

// Read the same key tables as the input handler. Show build sequences in full
// because the first key opens the page and the second chooses a building.
export function labelCommandKeys(panel: Element, building: string | null, selection: SelectionState): void {
  const paged = usesBuildPageKeys(selection);
  const open = paged && panel.querySelector('[data-build-page-chosen="true"]') !== null;
  const seen = new Set<string>();
  panel.querySelectorAll<HTMLButtonElement>('button[data-command],button[data-build-page]').forEach(button => {
    if (button.disabled) return;
    const command = button.dataset.command ?? '';
    // An open build page owns the worker shortcuts, even in empty slots.
    const page = button.dataset.buildPage as keyof typeof BUILD_PAGE_KEYS | undefined;
    if ((!paged && page) || (open && (page || unitCardKeyOf(command)))) return;
    if (paged && command.startsWith('build-')) {
      const slot = VILLAGER_BUILD_SLOTS[command.slice(6) as BuildableBuildingType];
      if (slot) {
        button.dataset.key = (open ? slot.key : BUILD_PAGE_KEYS[slot.page] + ' ' + slot.key).toUpperCase();
        if (open) button.setAttribute('aria-keyshortcuts', button.dataset.key);
      }
      return;
    }
    const key = page ? BUILD_PAGE_KEYS[page] : building ? buildingCardKeyOf(building, command) : unitCardKeyOf(command);
    if (!key || seen.has(key)) return;
    seen.add(key);
    button.dataset.key = key.toUpperCase();
    button.setAttribute('aria-keyshortcuts', key.toUpperCase());
  });
}

/**
 * The bridge's per-command "what is missing", indexed by the same
 * `data-command` hook the buttons carry. The simulation decides WHY a
 * command refuses; this only routes each sentence to its own control.
 */
export function commandReasons(selectionState: SelectionState): ReadonlyMap<string, string> {
  return new Map(
    selectionState.unavailableCommands.map((entry) => [
      `${entry.kind}-${entry.id}`,
      entry.reason,
    ]),
  );
}

export type CommandGroupKind =
  | 'action'
  | 'orders'
  | 'stance'
  | 'formation'
  | 'train'
  | 'market'
  | 'tribute'
  | 'research'
  | 'build';

// The heading names the section for assistive technology. Only the build
// group needs a visible header row for its page buttons and placement status.
export function renderCommandGroup(
  kind: CommandGroupKind,
  label: string,
  content: string,
  count: number,
  headingStatus = '',
  headingControls = '',
  sectionAttributes = '',
): string {
  if (!content) {
    return '';
  }
  const headingId = `hud-command-group-${kind}`;
  const listClass = kind === 'build' ? 'hud-build-menu' : 'hud-command-list';
  return `
    <section
      class="hud-command-group hud-command-group--${kind}"
      data-command-group="${kind}"
      data-command-group-count="${count}"
      ${sectionAttributes}
      aria-labelledby="${headingId}"
    >
      <div class="hud-command-group__heading">
        ${headingControls}
        <span class="hud-command-group__title" id="${headingId}">${label}</span>
        ${headingStatus}
        <span class="hud-command-group__count" aria-hidden="true">${count}</span>
      </div>
      <div class="${listClass}">${content}</div>
    </section>`;
}
