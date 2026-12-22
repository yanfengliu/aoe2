import { expect, it } from 'vitest';
import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepBridgeUntil, stepUntilGarrisoned } from './createSimulationBridge.helpers';

function village() {
  const b = createSimulationBridge('aoe2-prototype', { renderProjection: 'on-read' });
  const { units, buildings } = b.getEconomyState();
  const workers = units.filter(u => u.owner === 1 && u.unitType === 'villager');
  const town = buildings.find(s => s.owner === 1 && s.buildingType === 'town-center')!.id;
  return { b, first: workers[0]!.id, second: workers[1]!.id, third: workers[2]!.id, town };
}

function group(b: SimulationBridge, ids: number[]) {
  expect(b.selectUnitsByIds(ids)).toBe(true);
  expect(b.assignControlGroup(1)).toBe(true);
}

function selected(b: SimulationBridge, ids: number[]) {
  expect(b.getSelectedEntityRefs().map(ref => ref.id)).toEqual(ids);
  expect(b.getSelectionState().selectedEntityIds).toEqual(ids);
}

it.each([false, true])('recalls and appends only field workers without losing the sheltered member (inside first %s)', insideFirst => {
  const { b, first, second, third, town } = village();
  const members = insideFirst ? [second, first] : [first, second];
  group(b, members);
  expect(b.selectUnitsByIds([second])).toBe(true);
  expect(b.issueSeekShelter()).toBe(true);
  expect(stepUntilGarrisoned(b, second)).toBe(true);
  expect(b.recallControlGroup(1)).toBe(true);
  selected(b, [first]);
  expect(b.selectUnitsByIds([third])).toBe(true);
  expect(b.appendControlGroupToSelection(1)).toBe(true);
  selected(b, [third, first]);
  const loaded = createSimulationBridge(undefined, { savedGame: b.saveGame() });
  expect(loaded.recallControlGroup(1)).toBe(true);
  selected(loaded, [first]);
  expect(loaded.selectEntityById(town)).toBe(true);
  expect(loaded.issueAction('ungarrison')).toBe(true);
  expect(stepBridgeUntil(loaded, () => !!loaded.world.getComponent(second, 'position'), { maxSteps: 10 })).toBe(true);
  expect(loaded.recallControlGroup(1)).toBe(true);
  selected(loaded, members);
});

it('leaves the Transport Ship selected when the entire group is aboard, and recalls it on shore', () => {
  const b = createSimulationBridge('transport-fixture');
  const { units } = b.getEconomyState();
  const passenger = units.find(u => u.unitType === 'militia')!.id;
  const ship = units.find(u => u.unitType === 'transport-ship')!.id;
  group(b, [passenger]);
  expect(b.issueContextCommandAtEntity(ship)).toBe(true);
  expect(stepUntilGarrisoned(b, passenger)).toBe(true);
  expect(b.selectUnitsByIds([ship])).toBe(true);
  expect(b.appendControlGroupToSelection(1)).toBe(false);
  expect(b.recallControlGroup(1)).toBe(false);
  selected(b, [ship]);
  expect(b.getSelectionState().unitOrders).toContain('unload');
  expect(b.issueContextCommand(18, 10)).toBe(true);
  expect(stepBridgeUntil(b, () => b.world.getComponent(passenger, 'position')?.x === 18, { maxSteps: 180 })).toBe(true);
  expect(b.recallControlGroup(1)).toBe(true);
  selected(b, [passenger]);
});

it('does not send a mass delete order into the Town Center', () => {
  const { b, first, second, town } = village();
  group(b, [first, second]);
  expect(b.selectUnitsByIds([second])).toBe(true);
  expect(b.issueSeekShelter()).toBe(true);
  expect(stepUntilGarrisoned(b, second)).toBe(true);
  expect(b.recallControlGroup(1)).toBe(true);
  const field = b.world.getEntityRef(first)!;
  const sheltered = b.world.getEntityRef(second)!;
  expect(b.deleteSelectedEntities()).toBe(1);
  b.step(100);
  expect(b.world.isCurrent(field)).toBe(false);
  expect(b.world.isCurrent(sheltered)).toBe(true);
  expect(b.selectEntityById(town)).toBe(true);
  expect(b.recallControlGroup(1)).toBe(false);
  selected(b, [town]);
  expect(b.issueAction('ungarrison')).toBe(true);
  b.step(100);
  expect(b.recallControlGroup(1)).toBe(true);
  selected(b, [second]);
});

it('excludes a converted unit on recall or append, even when it was the inspected unit', () => {
  const { b, first, second } = village();
  group(b, [first, second]);
  const unit = b.world.getComponent(second, 'unit')!;
  b.world.runMaintenance(() => b.world.setComponent(second, 'unit', { ...unit, owner: 2 }));
  expect(b.selectEntityById(second)).toBe(true);
  expect(b.appendControlGroupToSelection(1)).toBe(true);
  selected(b, [first]);
  expect(b.recallControlGroup(1)).toBe(true);
  selected(b, [first]);
});

it('keeps a building and live livestock eligible without binding inspected enemies or natural resources', () => {
  const b = createSimulationBridge('selection-controls-fixture');
  const { buildings, units, resources } = b.getEconomyState();
  const home = buildings.find(s => s.owner === 1 && s.buildingType === 'house')!.id;
  const sheep = resources.find(r => r.owner === 1 && r.resourceType === 'sheep')!.id;
  expect(b.selectEntityById(home)).toBe(true);
  expect(b.assignControlGroup(2)).toBe(true);
  group(b, [sheep]);
  for (const id of [units.find(u => u.owner === 2)!.id, resources.find(r => r.resourceType === 'tree')!.id]) {
    expect(b.selectEntityById(id)).toBe(true);
    expect(b.assignControlGroup(1)).toBe(false);
    selected(b, [id]);
  }
  expect(b.recallControlGroup(1)).toBe(true);
  selected(b, [sheep]);
  expect(b.recallControlGroup(2)).toBe(true);
  selected(b, [home]);
});
