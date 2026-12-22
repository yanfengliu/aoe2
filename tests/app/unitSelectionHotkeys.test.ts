// @vitest-environment jsdom
import { expect, it, onTestFinished, vi } from 'vitest';
import { registerSelectionRecallHotkeys } from '../../src/app/bootstrap/selectionRecallHotkeys';
import { createHotkeyRegistry } from '../../src/game/control/HotkeyRegistry';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepUntilGarrisoned } from '../simulation/createSimulationBridge.helpers';

function setup(seed: string) {
  const registry = createHotkeyRegistry();
  onTestFinished(() => registry.dispose());
  const live = { bridge: createSimulationBridge(seed, { renderProjection: 'on-read' }), playing: true };
  const view = {
    centerCameraOnWorldPosition: vi.fn(),
    cancelGroundOrder: vi.fn(),
    filterUnitsOnScreen: vi.fn((ids: number[]) => ids),
  };
  const ring = registerSelectionRecallHotkeys(registry, () => live.bridge, view, () => live.playing);
  const selected = () => live.bridge.getSelectionState().selectedEntityIds;
  return { b: live.bridge, live, view, selected, ring };
}

const workers = { key: '>', code: 'Period', shiftKey: true };
const idle = { key: '<', code: 'Comma', shiftKey: true };
const army = { key: ',', code: 'Comma', ctrlKey: true };
const visible = { key: ',', code: 'Comma', altKey: true };
function press(chord: KeyboardEventInit, target: EventTarget = document) {
  const event = new KeyboardEvent('keydown', { ...chord, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

it('Shift-click on the idle bell selects all free villagers without moving the camera', () => {
  const { b, ring, selected, view, live } = setup('queued-orders-fixture');
  ring(true);
  expect(selected()).toHaveLength(2);
  expect(selected()).toEqual(b.getUnitRecallIds('idle-villagers'));
  expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
  ring();
  expect(selected()).toHaveLength(1);
  expect(view.centerCameraOnWorldPosition).toHaveBeenCalledOnce();
  live.playing = false;
  ring(true);
  expect(selected()).toHaveLength(1);
});

it('Shift+Period takes the bell’s idle villagers, skipping workers on orders, in shelter and owned by others', () => {
  const { b, view, selected } = setup('selection-controls-fixture');
  const own = b.getEconomyState().units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  expect(b.selectUnitsByIds([own[0]!])).toBe(true);
  expect(b.issueSeekShelter()).toBe(true);
  expect(stepUntilGarrisoned(b, own[0]!)).toBe(true);
  expect(b.selectUnitsByIds([own[1]!])).toBe(true);
  expect(b.issueMoveCommand(19, 7)).toBe(true);
  b.step(100);
  // Another worker can acquire a task while the first is walking to shelter.
  const eligible = Array.from({ length: b.countIdleVillagers() }, () => {
    expect(b.selectNextIdleVillager()).toBe(true);
    return selected()[0]!;
  });
  expect(eligible.length).toBeGreaterThan(1);
  expect(eligible.every(id => own.slice(2).includes(id))).toBe(true);
  expect(press(workers)).toBe(true);
  expect(selected()).toEqual(eligible);
  expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
  expect(view.cancelGroundOrder).toHaveBeenCalledOnce();
});

it('Ctrl+Comma includes a busy archer, Shift+Comma leaves an unrelated selection alone when no soldier is idle', () => {
  const { b, view, selected } = setup('queued-orders-fixture');
  const { units } = b.getEconomyState();
  const worker = units.find(u => u.owner === 1 && u.unitType === 'villager')!.id;
  const archer = units.find(u => u.owner === 1 && u.unitType === 'archer')!.id;
  const target = units.find(u => u.owner === 2 && u.unitType === 'militia')!.id;
  press(idle);
  expect(selected()).toEqual([archer]);
  expect(b.issueContextCommandAtEntity(target)).toBe(true);
  b.step(100);
  expect(b.selectUnitsByIds([worker])).toBe(true);
  expect(b.assignControlGroup(1)).toBe(true);
  expect(press(idle)).toBe(true);
  expect(selected()).toEqual([worker]);
  expect(view.cancelGroundOrder).toHaveBeenCalledOnce();
  press(army);
  expect(selected()).toEqual([archer]);
  expect(b.recallControlGroup(1)).toBe(true);
  expect(selected()).toEqual([worker]);
  expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
});

it('takes warships and skips economic vessels, a transport and its passenger across a bridge swap', () => {
  const { live, b, selected } = setup('naval-fixture');
  const galley = b.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'galley')!.id;
  press(army);
  expect(selected()).toEqual([galley]);
  live.bridge = createSimulationBridge('transport-fixture');
  const { units } = live.bridge.getEconomyState();
  const ship = units.find(u => u.unitType === 'transport-ship')!.id;
  const passenger = units.find(u => u.unitType === 'militia')!.id;
  press(army);
  expect(selected()).toEqual([passenger]);
  expect(live.bridge.issueContextCommandAtEntity(ship)).toBe(true);
  expect(stepUntilGarrisoned(live.bridge, passenger)).toBe(true);
  expect(live.bridge.selectUnitsByIds([ship])).toBe(true);
  for (const chord of [army, idle, visible]) {
    press(chord);
    expect(selected()).toEqual([ship]);
  }
});

it.each([['selection-cap-fixture', army], ['builder-cap-fixture', workers]] as const)(
  '%s takes the first 60 eligible IDs and leaves the next-id cycle in place', (seed, chord) => {
    const { b, selected } = setup(seed);
    const ids = b.getEconomyState().units.filter(u => u.owner === 1).map(u => u.id).sort((a, b) => a - b);
    expect(ids).toHaveLength(64);
    const next = chord === army ? b.selectNextIdleMilitary : b.selectNextIdleVillager;
    expect(next()).toBe(true);
    expect(selected()).toEqual(ids.slice(0, 1));
    press(chord);
    expect(selected()).toEqual(ids.slice(0, 60));
    expect(next()).toBe(true);
    expect(selected()).toEqual(ids.slice(1, 2));
  },
);

it('Alt+Comma tests the view before applying the cap and preserves the selection if the camera sees no soldiers', () => {
  const { b, selected, view } = setup('selection-cap-fixture');
  const ids = b.getEconomyState().units.map(u => u.id).sort((a, b) => a - b);
  view.filterUnitsOnScreen.mockImplementationOnce(all => all.slice(61));
  press(visible);
  expect(selected()).toEqual(ids.slice(61));
  view.filterUnitsOnScreen.mockReturnValueOnce([]);
  press(visible);
  expect(selected()).toEqual(ids.slice(61));
  expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
  expect(view.cancelGroundOrder).toHaveBeenCalledOnce();
});

it('reserves physical punctuation only on exact chords, ignoring repeats, text, modal and replay contexts', () => {
  const { b, selected, live } = setup('aoe2-prototype');
  const home = b.getEconomyState().buildings.find(s => s.owner === 1 && s.buildingType === 'town-center')!.id;
  expect(b.selectEntityById(home)).toBe(true);
  const input = document.createElement('input');
  document.body.append(input);
  onTestFinished(() => input.remove());
  for (const chord of [workers, army, idle, visible]) {
    expect(press(chord, input)).toBe(false);
    expect(press({ ...chord, metaKey: true })).toBe(false);
    expect(press({ ...chord, code: 'NumpadDecimal' })).toBe(false);
    press({ ...chord, repeat: true });
    live.playing = false;
    press(chord);
    live.playing = true;
    expect(selected()).toEqual([home]);
  }
  expect(press(workers)).toBe(true);
  expect(selected()).toHaveLength(3);
});

it('does not change the army or its groups through a menu or replay', () => {
  const { b, selected, live, ring, view } = setup('queued-orders-fixture');
  press(army);
  const before = selected();
  expect(before.length).toBeGreaterThan(0);
  expect(b.assignControlGroup(1)).toBe(true);
  live.playing = false;
  for (const chord of [
    { key: 'Delete', shiftKey: true }, { key: 'Delete' }, { key: 'h' },
    { key: '.' }, { key: ',' }, { code: 'Digit2', ctrlKey: true }, { code: 'Digit1' },
  ]) {
    expect(press(chord)).toBe(false);
    expect(selected()).toEqual(before);
  }
  ring();
  expect(selected()).toEqual(before);
  expect(view.centerCameraOnWorldPosition).not.toHaveBeenCalled();
  expect(b.getDebugSnapshot().pendingHumanCommands).toBe(0);
  expect(b.recallControlGroup(2)).toBe(false);
  live.playing = true;
  expect(press({ key: 'Delete', shiftKey: true })).toBe(true);
  expect(b.getDebugSnapshot().pendingHumanCommands).toBe(before.length);
});
