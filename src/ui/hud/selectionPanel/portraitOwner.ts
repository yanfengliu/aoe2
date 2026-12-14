import type { RenderState, SelectionState } from '../../../game/simulation/types';
import { createBuildingPainter } from '../icons/buildingPortrait';
import { writeData } from '../hudDomWrites';

// A selection can outlive a conversion. Keep the command buttons on the
// local player's palette. Only a visible portrait borrows another colour.
export function createPortraitPainter(host: HTMLElement, read?: () => RenderState) {
  const paintBuilding = createBuildingPainter(host);
  let previous: RenderState | undefined;
  let summary: Element | null = null;

  return (selection: SelectionState): void => {
    const ids = selection.selectedEntityIds;
    if (!ids.length) {
      previous = undefined;
      summary = null;
      return;
    }
    const view = read?.();
    if (view && previous === view && summary === host.firstElementChild) return;
    previous = view;
    summary = host.firstElementChild;
    const visible = new Map<number, RenderState['entities'][number]>();
    if (view) {
      // Live pieces follow the terrain. Start at the tail and stop as
      // soon as the whole group is accounted for, in any drawing order.
      const pending = new Set(ids);
      for (let i = view.entities.length - 1; i >= 0 && pending.size; i--) {
        const e = view.entities[i]!;
        if (e.kind === 'tile' || e.isMemory || !pending.delete(e.id)) continue;
        visible.set(e.id, e);
      }
    }
    const fallback = view ? 'unknown' : String(selection.owner ?? (selection.selectedEntityType === 'sheep' ? 0 : 1));
    for (const node of host.querySelectorAll<HTMLElement>('.hud-selection-unit-chip, [data-selection-member]')) {
      const id = node.dataset.selectionMember === undefined ? ids[0]! : Number(node.dataset.selectionMember);
      const entity = visible.get(id);
      const owner = entity ? String(entity.owner ?? (entity.entityType === 'sheep' ? 0 : 1)) : fallback;
      writeData(node, 'portraitOwner', owner);
      paintBuilding(node, entity);
    }
  };
}
