import type { GarrisonRelease, SelectionState } from '../../../game/simulation/types';
import { formatEntityName } from '../displayNames';
import {
  groupMemberHealth, groupPanelGesture, refreshGroupPanelHealth,
  renderMember, selectionAfterGroupPanelClick, type GroupHealthReader,
} from './groupPanel';
import { listenForGroupPanelClicks } from './groupPanelInput';
import { trackPanelPress } from './pressHold';

type Roster = NonNullable<SelectionState['garrison']>;

function members(roster: Roster) {
  // Removing the first villager must not put archers under the same
  // pointer. Group by a fixed type order, keeping entry order within it.
  const rank = (kind: string) => kind === 'villager' ? '' : kind;
  return roster.occupants.map(({ ref, type }) => ({ id: ref.id, kind: type }))
    .sort((a, b) => rank(a.kind).localeCompare(rank(b.kind), 'en'));
}

// The bar grows independently of the command deck and production queue.
// Save the identities behind the actual portraits, including the one
// clicked when Ctrl sends everyone else out.
export function createGarrisonPanel(
  panel: HTMLElement, health: GroupHealthReader, release: (order: GarrisonRelease) => void,
) {
  const row = panel.ownerDocument.createElement('div');
  row.className = 'hud-garrison';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Garrisoned units');
  const hold = trackPanelPress(row);
  let shown: Roster | undefined;
  let signature = '';
  const stop = listenForGroupPanelClicks(row, (icon, event) => {
    if (!shown) return;
    const id = Number(icon.dataset.selectionMember);
    const anchor = shown.occupants.find(member => member.ref.id === id)?.ref;
    if (!anchor) return;
    const ids = new Set(selectionAfterGroupPanelClick(members(shown), id, groupPanelGesture(event)));
    if (ids.size === 0) return;
    const units = shown.occupants.map(member => member.ref).filter(ref => ids.has(ref.id));
    release({ owner: shown.owner, building: shown.building, anchor, units });
  });

  function update(roster: Roster | undefined) {
    if (!roster) {
      if (shown) {
        row.remove();
        shown = undefined;
        signature = '';
      }
      return;
    }
    const key = JSON.stringify(roster);
    if (key === signature || (hold.held && shown?.building.id === roster.building.id
      && shown.building.generation === roster.building.generation)) {
      refreshGroupPanelHealth(row, health, 'Ungarrison ');
      return;
    }
    const focus = row.querySelector<HTMLElement>(':focus')?.dataset.selectionMember;
    shown = roster;
    signature = key;
    row.style.setProperty('--capacity', String(roster.capacity));
    row.innerHTML = members(roster).map(member => {
      const name = formatEntityName(member.kind);
      const tip = 'Ungarrison ' + name + '\nClick for this unit. Shift releases the same type. Ctrl releases everyone else. Ctrl+Shift releases the other types.';
      return renderMember(member, tip, groupMemberHealth(health(member.id)), 'Ungarrison ');
    }).join('');
    if (!row.parentElement) panel.after(row);
    if (focus) row.querySelector<HTMLElement>('[data-selection-member="' + focus + '"]')?.focus({ preventScroll: true });
  }

  return { update, destroy() { hold.dispose(); stop(); row.remove(); } };
}
