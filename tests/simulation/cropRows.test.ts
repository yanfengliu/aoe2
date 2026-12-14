import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { selectOwnedUnitDirect, stepBridgeUntil } from './createSimulationBridge.helpers';

it('shows the remaining rows before the first tick and uses the current food capacity', () => {
  const initial = createSimulationBridge('rally-gather-eligibility-fixture');
  const farm = initial.getEconomyState().resources.find((r) => r.resourceType === 'farm' && r.x === 8 && r.y === 12)!;
  const inView = (b: typeof initial) => b.getRenderState().entities.find((e) => e.id === farm.id)!;
  expect(inView(initial).cropRows).toBe(4);
  for (const [amount, maxAmount, rows] of [
    [100, 175, 4],
    [101, 175, 5],
    [1, 175, 1],
    [0, 175, 0],
    [125, 550, 2],
    [550, 550, 7],
  ]) {
    initial.world.runMaintenance(() => {
      initial.world.setComponent(farm.id, 'resource', {
        resourceType: 'farm',
        amount,
        maxAmount,
        owner: 1,
        baseOwner: 1,
      });
    });
    const loaded = createSimulationBridge(undefined, { savedGame: initial.saveGame() });
    const view = inView(loaded);
    expect(view.isMemory).toBe(false);
    expect(view.cropRows ?? 7).toBe(rows);
    expect(view.berriesPerBunch).toBeUndefined();
    expect(loaded.getRenderState().entities.some((e) => e.entityType !== 'farm' && e.cropRows !== undefined)).toBe(
      false,
    );
  }
});

it('restores all rows after automatic reseeding without selecting the farm', () => {
  const b = createSimulationBridge('civ-farmer-reseed-fixture', { civilizationsByOwner: new Map([[1, 'Khmer']]) });
  const farm = () => b.getRenderState().entities.find((e) => e.entityType === 'farm' && e.owner === 1)!;
  const first = farm();
  expect(first.cropRows).toBe(1);
  expect(b.selectEntityAtCell(19, 12)).toBe(true);
  expect(b.issueContextCommand(20, 12)).toBe(true);
  b.clearSelection();
  expect(stepBridgeUntil(b, () => farm()?.cropRows === undefined, { maxSteps: 600 })).toBe(true);
  expect(farm()).toMatchObject({ id: first.id, generation: first.generation, selected: false });
  expect(b.getEconomyState().resources.find((r) => r.id === first.id)?.amount).toBe(175);
}, 30000);

it('keeps a partially cut enemy field out of fog memory through save and load', () => {
  const setup = createSimulationBridge('fog-memory-fixture');
  const id = setup.getEconomyState().buildings.find((b) => b.owner === 2 && b.buildingType === 'house')!.id;
  setup.world.runMaintenance(() => {
    setup.world.setComponent(id, 'building', { owner: 2, buildingType: 'farm' });
    setup.world.setComponent(id, 'resource', {
      resourceType: 'farm',
      amount: 62,
      maxAmount: 175,
      owner: 2,
      baseOwner: 2,
    });
  });
  const b = createSimulationBridge(undefined, { savedGame: setup.saveGame() });
  const view = (bridge = b) => bridge.getRenderState().entities.find((e) => e.id === id);
  expect(stepBridgeUntil(b, () => view()?.isMemory === false, { maxSteps: 20 })).toBe(true);
  expect(view()).toMatchObject({ entityType: 'farm', cropRows: 3 });
  expect(selectOwnedUnitDirect(b, 1, 'scout')).toBe(true);
  expect(b.issueMoveCommand(4, 5)).toBe(true);
  expect(stepBridgeUntil(b, () => view()?.isMemory === true, { maxSteps: 400 })).toBe(true);
  expect(view()?.cropRows).toBeUndefined();
  const loaded = createSimulationBridge(undefined, { savedGame: b.saveGame() });
  expect(view(loaded)).toMatchObject({ entityType: 'farm', isMemory: true });
  expect(view(loaded)?.cropRows).toBeUndefined();
});
