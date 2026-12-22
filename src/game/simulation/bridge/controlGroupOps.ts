// Control groups (v0.3.104; persisted v0.3.112; DE's twenty, work 142): Ctrl+digit
// binds the CURRENT selection to a group; the digit recalls the survivors. The
// groups live in a codec, so a save carries them and a loaded game recalls the
// same groups. A member in a shelter or aboard a ship keeps its place in the
// group but cannot receive orders until it is on the map again.
//
// A group is an index 0-19 (`controlGroupIndex`): the digit for DE's groups 1 to
// 10 (Ctrl+0 is group 10, index 0, as before work 142), and 10 plus the digit
// for groups 11 to 20, the same keys with Alt. A save written before work 142
// holds indexes 0-9 only, which mean what they meant (spec §15.3).
//
// A unit is in one group at a time, as DE shows it ("Each unit's assigned
// number", a DE player, 2019): binding a group takes its units out of every
// other group, and a group left empty is forgotten. Shift with a group's key
// adds the group to the selection and changes no group: DE's default since
// update 36202 ("Selecting more than one control group using Shift no longer
// merges them into one group by default"), its Shift Group Appending off.

import type { EntityRef } from 'civ-engine';

import type { GameWorld } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { controlGroupsCodec } from './bridgeStateSerialize';

/** DE's twenty control groups (`GROUP_COMMAND_HOTKEYS`). */
export const CONTROL_GROUP_COUNT = 20;

/** The group a digit key reaches: 1-9 and 0 alone are groups 1-10 (index =
 *  digit), and with Alt groups 11-20 (index = 10 + digit). */
export function controlGroupIndex(digit: number, alt: boolean): number {
  return (alt ? 10 : 0) + digit;
}

const isGroup = (group: number): boolean => Number.isInteger(group) && group >= 0 && group < CONTROL_GROUP_COUNT;
const sameRef = (a: EntityRef, b: EntityRef): boolean => a.id === b.id && a.generation === b.generation;

export function createControlGroupOps(deps: {
  world: GameWorld;
  humanPlayerId: number;
  accessor: BridgeStateAccessor;
  getSelectedEntityRefs: () => readonly EntityRef[];
  selectByRefs: (refs: readonly EntityRef[]) => boolean;
}) {
  const { world, humanPlayerId, accessor } = deps;

  // Inspecting an enemy or a resource is a valid selection. A group is
  // for the player's own units, buildings and living livestock only.
  function owned(ref: EntityRef): boolean {
    if (!world.isCurrent(ref)) return false;
    const actor = world.getComponent(ref.id, 'unit') ?? world.getComponent(ref.id, 'building');
    if (actor) return actor.owner === humanPlayerId;
    const animal = world.getComponent(ref.id, 'resource');
    return animal?.resourceType === 'sheep' && animal.owner === humanPlayerId
      && animal.amount > 0 && !animal.carcass;
  }

  const onMap = (ref: EntityRef): boolean => !!world.getComponent(ref.id, 'position');
  const selectedMembers = () => deps.getSelectedEntityRefs().filter(ref => owned(ref) && onMap(ref));

  /** Takes these refs out of every group but `keep`; true when one changed. */
  function takeOutOfGroups(groups: Map<number, EntityRef[]>, refs: readonly EntityRef[], keep: number | null): boolean {
    let changed = false;
    for (const [group, members] of [...groups]) {
      if (group === keep) continue;
      const left = members.filter((member) => !refs.some((ref) => sameRef(ref, member)));
      if (left.length === members.length) continue;
      changed = true;
      if (left.length === 0) groups.delete(group); else groups.set(group, left);
    }
    return changed;
  }

  function assignControlGroup(group: number): boolean {
    if (!isGroup(group)) return false;
    const refs = selectedMembers();
    if (refs.length === 0) return false;
    const groups = accessor.get(controlGroupsCodec);
    takeOutOfGroups(groups, refs, group);
    groups.set(group, refs.slice());
    accessor.markDirty(controlGroupsCodec);
    return true;
  }

  /** DE's Append Group (Shift with the group's key), Shift Group Appending
   *  off: the group's survivors join the selection, and no group changes. */
  function appendControlGroupToSelection(group: number): boolean {
    if (!isGroup(group)) return false;
    const members = accessor.get(controlGroupsCodec).get(group)?.filter(ref => owned(ref) && onMap(ref));
    if (!members?.length) return false;
    return deps.selectByRefs([...selectedMembers(), ...members]);
  }

  /** DE's Ungroup Control Group (U): the selection leaves its groups. */
  function ungroupSelection(): boolean {
    const refs = selectedMembers();
    if (refs.length === 0) return false;
    const groups = accessor.get(controlGroupsCodec);
    if (!takeOutOfGroups(groups, refs, null)) return false;
    accessor.markDirty(controlGroupsCodec);
    return true;
  }

  function recallControlGroup(group: number): boolean {
    if (!isGroup(group)) return false;
    const groups = accessor.get(controlGroupsCodec);
    const refs = groups.get(group);
    if (!refs || refs.length === 0) return false;
    const members = refs.filter(owned);
    if (members.length !== refs.length) {
      if (members.length) groups.set(group, members); else groups.delete(group);
      accessor.markDirty(controlGroupsCodec);
    }
    const field = members.filter(onMap);
    // An unavailable group must leave the current selection intact.
    return field.length > 0 && deps.selectByRefs(field);
  }

  return { assignControlGroup, appendControlGroupToSelection, ungroupSelection, recallControlGroup };
}
