import { describe, expect, it } from 'vitest';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { renderSelectionActivity } from '../../src/ui/hud/selectionPanel/render';

type Bridge = ReturnType<typeof createSimulationBridge>;

function open(seed: string, type: string) {
  const game = createSimulationBridge(seed);
  const actor = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === type)!;
  expect(game.selectEntityById(actor.id)).toBe(true);
  return game;
}

function activityAfter(game: Bridge, ticks: number, verb: string, label: string) {
  for (let i = 0; i < ticks; ++i) game.step(100);
  const state = game.getSelectionState();
  expect(state.activity?.verb).toBe(verb);
  expect(renderSelectionActivity(state)).toContain('>' + label + '</div>');
}

describe('the selection panel names active orders', () => {
  it('names a building repair on approach, during work, and after load and clears it on completion', () => {
    const game = open('repair-fixture', 'villager');
    const house = game.getEconomyState().buildings.find(b => b.buildingType === 'house')!;
    expect(game.issueContextCommandAtEntity(house.id)).toBe(true);
    activityAfter(game, 1, 'repairing', 'Repairing House');
    activityAfter(game, 64, 'repairing', 'Repairing House');
    const resumed = createSimulationBridge('repair-fixture', { savedGame: game.saveGame() });
    const worker = resumed.getEconomyState().units.find(u => u.unitType === 'villager')!;
    expect(resumed.selectEntityById(worker.id)).toBe(true);
    activityAfter(resumed, 0, 'repairing', 'Repairing House');
    activityAfter(resumed, 230, 'idle', 'Idle');
    expect(resumed.getEntityHealth(house.id)?.currentHp).toBe(900);
  });

  it('names a repaired unit and includes the worker in the group breakdown', () => {
    const game = open('unit-repair-fixture', 'villager');
    const ram = game.getEconomyState().units.find(u => u.unitType === 'battering-ram' && u.x === 14)!;
    expect(game.issueContextCommandAtEntity(ram.id)).toBe(true);
    activityAfter(game, 20, 'repairing', 'Repairing Battering Ram');
    expect(game.selectUnitsInBox(8, 6, 18, 16)).toBe(true);
    const group = game.getSelectionState();
    expect(group.selectedCount).toBeGreaterThan(1);
    expect(group.activityBreakdown?.entries[0]).toEqual({ label: 'repairing', count: 1 });
    expect(renderSelectionActivity(group)).toContain('1 repairing');
  });

  it('names the destination on the walk to garrison', () => {
    const game = open('repair-fixture', 'villager');
    const hall = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    expect(game.issueContextCommandAtEntity(hall.id, { garrison: true })).toBe(true);
    activityAfter(game, 14, 'garrisoning', 'Entering Town Center');
  });

  it('distinguishes an attack move from walking or waiting', () => {
    const game = open('aoe2-prototype', 'scout');
    expect(game.issueAttackMoveCommand(20, 20)).toBe(true);
    activityAfter(game, 12, 'attack move', 'Attack move');
  });

  it('reports food gathering and the dock trip for a fishing ship', () => {
    const game = open('fish-trap-fixture', 'fishing-ship');
    const ship = game.getSelectionState().selectedEntityId!;
    expect(game.beginBuildingPlacement('fish-trap')).toBe(true);
    expect(game.confirmBuildingPlacement(18, 9)).toBe(true);
    expect(stepBridgeUntil(game, () => game.getEconomyState().buildings.some(
      b => b.buildingType === 'fish-trap' && b.isComplete,
    ), { maxSteps: 2000 })).toBe(true);
    expect(game.selectEntityById(ship)).toBe(true);
    expect(game.issueContextCommand(18, 9)).toBe(true);
    activityAfter(game, 1, 'gathering', 'Gathering food');
    expect(stepBridgeUntil(game, () => game.getEconomyState().units.some(
      u => u.id === ship && u.task === 'to-dropoff',
    ), { maxSteps: 900 })).toBe(true);
    activityAfter(game, 0, 'dropping off', 'Dropping off food');
    expect(game.selectUnitsInBox(0, 0, 22, 20)).toBe(true);
    expect(game.getSelectionState().activityBreakdown?.entries).toContainEqual({ label: 'dropping off', count: 1 });
  });

  it('distinguishes a standing patrol from a single leg and ends it on a manual move', () => {
    const game = open('aoe2-prototype', 'scout');
    const scout = game.getSelectionState().selectedEntityId!;
    expect(game.issuePatrolCommand(16, 7)).toBe(true);
    activityAfter(game, 12, 'patrolling', 'Patrolling');
    expect(game.selectUnitsInBox(0, 0, 22, 20)).toBe(true);
    expect(game.getSelectionState().activityBreakdown?.entries).toContainEqual({ label: 'patrolling', count: 1 });
    expect(game.selectEntityById(scout)).toBe(true);
    expect(game.issueMoveCommand(12, 12)).toBe(true);
    activityAfter(game, 1, 'moving', 'Moving');
    expect(game.issueAttackMoveCommand(16, 7)).toBe(true);
    activityAfter(game, 1, 'attack move', 'Attack move');
  });

  it('shows a fight on patrol, then the resumed patrol', () => {
    const game = open('auto-aggro-idle-militia-in-vision-fixture', 'militia');
    const target = game.getEconomyState().units.find(u => u.owner === 2 && u.unitType === 'spearman')!;
    expect(game.issuePatrolCommand(target.x, target.y)).toBe(true);
    expect(stepBridgeUntil(game, () => game.getSelectionState().activity?.verb === 'attacking', { maxSteps: 60 })).toBe(true);
    activityAfter(game, 0, 'attacking', 'Attacking Spearman');
    expect(stepBridgeUntil(game, () => !game.getEconomyState().units.some(
      u => u.id === target.id,
    ), { maxSteps: 900 })).toBe(true);
    activityAfter(game, 1, 'patrolling', 'Patrolling');
  });

  it('labels an attack on a cell with no target entity', () => {
    const game = open('mangonel-vs-clustered-infantry-fixture', 'mangonel');
    expect(game.issueAttackGroundCommand(16, 12)).toBe(true);
    activityAfter(game, 1, 'attacking ground', 'Attacking ground');
  });
});
