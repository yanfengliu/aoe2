// Selection-recall hotkeys (extracted from createApp for the 500-line cap):
// idle cycles and select-all commands, Delete, DE's control groups
// (controlGroupHotkeys.ts), and H and the other go-to keys
// (goToBuildingHotkeys.ts).

import type { HotkeyHandler, HotkeySpec } from '../../game/control/HotkeyRegistry';
import type { SimulationBridge } from '../../game/simulation/createSimulationBridge';
import { registerControlGroupHotkeys } from './controlGroupHotkeys';
import { registerGoToBuildingHotkeys } from './goToBuildingHotkeys';
import { centreOnObject, type CentringViewLike } from './goToObject';

interface SelectionView extends CentringViewLike {
  filterUnitsOnScreen(ids: number[]): number[];
  cancelGroundOrder(): void;
}

interface HotkeyRegistryLike {
  register(spec: HotkeySpec, handler: HotkeyHandler): void;
}

function centerOnPrimarySelection(bridge: SimulationBridge, view: CentringViewLike): void {
  centreOnObject(bridge, view, bridge.getSelectionState().selectedEntityId);
}

export function registerSelectionRecallHotkeys(
  registry: HotkeyRegistryLike,
  // A GETTER, not the bridge: createApp swaps the bridge on save-load, and a
  // captured reference would leave every hotkey bound to the dead world.
  bridgeRef: () => SimulationBridge,
  view: SelectionView,
  canSelect: () => boolean,
): (all?: boolean) => void {
  // The menu, reference panels and replay own the keyboard. Guard every
  // binding here, including deletion and the nested group/building keys.
  const hotkeyRegistry: HotkeyRegistryLike = {
    register(spec, handler) {
      registry.register(spec, event => canSelect() ? handler(event) : false);
    },
  };
  // DE's definitive profile (node scripts/dumpDeHotkeys.mjs). Physical
  // punctuation keys survive Shift typing '>' or '<'. Select-all keeps
  // the camera, the control groups and both idle cycles in place.
  type UnitSet = Parameters<SimulationBridge['getUnitRecallIds']>[0];
  const recallUnits = (kind: UnitSet, onScreen = false): void => {
    const bridge = bridgeRef();
    if (bridge.getMatchState().outcome !== 'running') return;
    const candidates = bridge.getUnitRecallIds(kind);
    // Test the same drawn bodies as double-click before applying the
    // selection cap. No matches preserves the selection and pending order.
    const ids = onScreen ? view.filterUnitsOnScreen(candidates) : candidates;
    if (ids.length && bridge.selectUnitsByIds(ids)) view.cancelGroundOrder();
  };
  const selectAll = (kind: UnitSet, onScreen = false): HotkeyHandler => event => {
    if (!event.repeat) recallUnits(kind, onScreen);
  };
  hotkeyRegistry.register({ code: 'Period', shift: true }, selectAll('idle-villagers')); // 19077
  hotkeyRegistry.register({ code: 'Comma', ctrl: true }, selectAll('military')); // 19076
  hotkeyRegistry.register({ code: 'Comma', shift: true }, selectAll('idle-military')); // 19140
  hotkeyRegistry.register({ code: 'Comma', alt: true }, selectAll('military', true)); // 19078

  // The idle villager bell (v0.3.103): '.' or the bottom-left button selects
  // the next standing-around villager (round-robin) and centres the camera.
  const selectNextIdleVillagerAndCenter = (): void => {
    if (!bridgeRef().selectNextIdleVillager()) return;
    centerOnPrimarySelection(bridgeRef(), view);
  };
  hotkeyRegistry.register({ key: '.' }, selectNextIdleVillagerAndCenter);
  // Control groups (v0.3.104; DE's twenty and their keys since work 142).
  registerControlGroupHotkeys(hotkeyRegistry, bridgeRef, view);
  // The Delete key (v0.3.114): remove the primary selected own entity —
  // AoE2's own affordance for freeing population or clearing a misbuild.
  hotkeyRegistry.register({ key: 'Delete' }, () => {
    bridgeRef().deleteSelectedEntity();
  });
  // Shift+Delete (work 142): DE's DELETE_UNITS (19036, "Delete All Selected
  // Units"), every selected entity of the player's; Delete is DELETE_UNIT.
  hotkeyRegistry.register({ key: 'Delete', shift: true }, () => {
    bridgeRef().deleteSelectedEntities();
  });
  // ',' (v0.3.155): the idle-MILITARY cycle, DE's companion to '.'.
  hotkeyRegistry.register({ key: ',' }, () => {
    if (!bridgeRef().selectNextIdleMilitary()) return;
    centerOnPrimarySelection(bridgeRef(), view);
  });
  // H and DE's go-to and select-all building keys (work 142).
  registerGoToBuildingHotkeys(hotkeyRegistry, bridgeRef, view);
  return (all = false) => {
    if (!canSelect()) return;
    if (all) recallUnits('idle-villagers');
    else selectNextIdleVillagerAndCenter();
  };
}
