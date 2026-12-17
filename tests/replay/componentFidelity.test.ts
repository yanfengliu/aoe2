import { deepEqualWithPath, SessionRecorder, snapshotAtTick, type WorldSnapshot } from 'civ-engine';
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import {
  placeBuildingNearTownCenter,
  selectOwnedBuildingDirect,
  selectOwnedUnitDirect,
  stepBridgeUntil,
  stepUntilBuildingComplete,
  stepUntilGarrisoned,
} from '../simulation/createSimulationBridge.helpers';

it('restores position and sight in live entity order when a villager leaves the town center', () => {
  const bridge = createSimulationBridge('aoe2-prototype');
  const { world } = bridge;
  const villager = bridge.getEconomyState().units.find((unit) =>
    unit.owner === 1 && unit.unitType === 'villager' && unit.x === 6 && unit.y === 8,
  )!;
  expect(bridge.selectEntityAtCell(6, 8)).toBe(true);
  expect(bridge.issueContextCommand(8, 8, true)).toBe(true);
  expect(stepUntilGarrisoned(bridge, villager.id)).toBe(true);
  expect(world.getComponent(villager.id, 'visionSource')).toBeUndefined();

  const recorder = new SessionRecorder({ world, snapshotInterval: null, terminalSnapshot: false });
  recorder.connect();
  expect(bridge.selectEntityAtCell(8, 8)).toBe(true);
  expect(bridge.issueAction('ungarrison')).toBe(true);
  bridge.step(100);
  expect(world.getComponent(villager.id, 'visionSource')).toBeDefined();
  const live = world.serialize();
  bridge.step(100);
  recorder.disconnect();

  expect(recorder.lastError).toBeNull();
  const bundle = recorder.toBundle();
  expect(bundle.snapshots).toHaveLength(0);
  const folded = snapshotAtTick(bundle, live.tick);
  for (const key of ['position', 'visionSource']) {
    const ids = live.components[key]!.map(([id]) => id);
    expect(ids).toContain(villager.id);
    expect(folded.components[key]!.map(([id]) => id)).toEqual(ids);
  }
});

type Bridge = ReturnType<typeof createSimulationBridge>;

function recordChanges(bridge: Bridge, run: () => void) {
  const { world } = bridge;
  const recorder = new SessionRecorder({ world, snapshotInterval: null, terminalSnapshot: false });
  recorder.connect();
  run();
  const live = world.serialize();
  bridge.step(100);
  recorder.disconnect();
  expect(recorder.lastError).toBeNull();
  const bundle = recorder.toBundle();
  expect(bundle.snapshots).toHaveLength(0);
  const folded = snapshotAtTick(bundle, live.tick);
  return { live, folded, bundle };
}

function changedIds(before: WorldSnapshot, after: WorldSnapshot, key: string) {
  const previous = new Map(before.components[key]);
  return after.components[key]!
    .filter(([id, value]) => !deepEqualWithPath(value, previous.get(id)).equal)
    .map(([id]) => id);
}

it('records the last work, cargo, node yield and scout turn between checkpoints', () => {
  const bridge = createSimulationBridge('aoe2-prototype', {
    victory: 'conquest-only', forceAiForOwners: new Set([1]),
  });
  // The scouts follow orders before returning to their roaming bounds.
  // Keep the original work sample and also catch a real change of heading,
  // independent of the length of their first trip.
  const headings = [...bridge.world.query('velocity')].map(id => ({
    id, heading: { ...bridge.world.getComponent(id, 'velocity')! },
  }));
  let work!: WorldSnapshot;
  const { live, folded, bundle } = recordChanges(bridge, () => {
    for (let i = 0; i < 45; i++) bridge.step(100);
    work = bridge.world.serialize();
    expect(stepBridgeUntil(bridge, () => headings.some(({ id, heading }) => {
      const velocity = bridge.world.getComponent(id, 'velocity');
      return velocity && (velocity.dx !== heading.dx || velocity.dy !== heading.dy);
    }), { maxSteps: 120 })).toBe(true);
  });

  for (const key of ['gatherer', 'resource']) {
    expect(changedIds(bundle.initialSnapshot, work, key).length, key).toBeGreaterThan(0);
  }
  expect(deepEqualWithPath(snapshotAtTick(bundle, work.tick), work)).toEqual({ equal: true });
  for (const key of ['gatherer', 'velocity', 'resource']) {
    expect(changedIds(bundle.initialSnapshot, live, key).length, key).toBeGreaterThan(0);
    expect.soft(changedIds(folded, live, key), key).toEqual([]);
  }
  expect(deepEqualWithPath(folded, live)).toEqual({ equal: true });
});

it('leaves unchanged workers and straight-line motion out of the per-tick recording', () => {
  const bridge = createSimulationBridge('aoe2-prototype');
  const before = bridge.world.serialize();
  const { live, bundle } = recordChanges(bridge, () => bridge.step(100));
  for (const key of ['gatherer', 'velocity']) {
    const changed = changedIds(before, live, key);
    expect(changed.length).toBeLessThan(before.components[key]!.length);
    const updates = bundle.ticks[0]!.diff.components[key]?.set ?? [];
    expect(updates.map(([id]) => id).sort((a, b) => a - b)).toEqual(changed);
  }
});

function expectChanges(bridge: Bridge, key: string, run: () => void): void {
  const { live, folded, bundle } = recordChanges(bridge, run);
  expect(changedIds(bundle.initialSnapshot, live, key).length, key).toBeGreaterThan(0);
  expect(deepEqualWithPath(folded, live)).toEqual({ equal: true });
}

it('replaces scaffolding with the completed building between checkpoints', () => {
  const bridge = createSimulationBridge('aoe2-prototype');
  expect(bridge.selectEntityAtCell(6, 8)).toBe(true);
  placeBuildingNearTownCenter(bridge, 'barracks');
  expectChanges(bridge, 'renderable', () => {
    expect(stepUntilBuildingComplete(bridge, 1, 'barracks')).toBe(true);
  });
});

it('clears visible damage on the tick a worker repairs the house past the threshold', () => {
  const bridge = createSimulationBridge('repair-fixture');
  const house = bridge.getEconomyState().buildings.find((b) => b.buildingType === 'house' && b.owner === 1)!;
  bridge.step(100);
  expect(bridge.world.getComponent(house.id, 'renderable')?.visualVariant).toBe('damaged');
  expect(selectOwnedUnitDirect(bridge, 1, 'villager')).toBe(true);
  expectChanges(bridge, 'renderable', () => {
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    expect(stepBridgeUntil(bridge, () =>
      bridge.world.getComponent(house.id, 'renderable')?.visualVariant === 'complete',
    )).toBe(true);
  });
});

it('records a change of building owner, tint and sight together', () => {
  const bridge = createSimulationBridge('redemption-buildings-fixture');
  const house = bridge.getEconomyState().buildings.find((b) => b.buildingType === 'house')!;
  expect(selectOwnedUnitDirect(bridge, 1, 'monk')).toBe(true);
  expectChanges(bridge, 'building', () => {
    expect(bridge.issueContextCommandAtEntity(house.id)).toBe(true);
    expect(stepBridgeUntil(bridge, () => bridge.world.getComponent(house.id, 'building')?.owner === 1)).toBe(true);
  });
});

it('records the larger sight radius after researching Town Watch', () => {
  const bridge = createSimulationBridge('los-techs-fixture');
  expect(bridge.selectEntityAtCell(4, 4)).toBe(true);
  expectChanges(bridge, 'visionSource', () => {
    expect(bridge.queueResearch('town-watch')).toBe(true);
    for (let i = 0; i < 260; i++) bridge.step(100);
  });
});

it('updates the existing unit and its appearance when research completes', () => {
  const bridge = createSimulationBridge('militia-line-fixture', {
    civilizationsByOwner: new Map([[1, 'Japanese'], [2, 'Japanese']]),
  });
  const unit = bridge.getEconomyState().units.find((u) => u.owner === 1 && u.unitType === 'militia')!;
  expect(selectOwnedBuildingDirect(bridge, 1, 'barracks')).toBe(true);
  expectChanges(bridge, 'unit', () => {
    expect(bridge.queueResearch('man-at-arms-upgrade')).toBe(true);
    expect(stepBridgeUntil(bridge, () => bridge.world.getComponent(unit.id, 'unit')?.unitType === 'man-at-arms')).toBe(true);
  });
});

it('captures the first damage sweep, even without a builder or repair order', () => {
  const bridge = createSimulationBridge('damage-showcase-fixture');
  expectChanges(bridge, 'renderable', () => bridge.step(100));
});

it('captures the old unit changing sides, including vision and team color', () => {
  const bridge = createSimulationBridge('monk-convert-fixture');
  const target = bridge.getEconomyState().units.find((u) => u.owner === 2 && u.unitType === 'militia')!;
  expect(selectOwnedUnitDirect(bridge, 1, 'monk')).toBe(true);
  expectChanges(bridge, 'unit', () => {
    expect(bridge.issueContextCommandAtEntity(target.id)).toBe(true);
    expect(stepBridgeUntil(bridge, () => bridge.world.getComponent(target.id, 'unit')?.owner === 1)).toBe(true);
  });
});

it('remembers fractional payments when no other work field changes', () => {
  const bridge = createSimulationBridge('aoe2-prototype');
  const { world } = bridge;
  const unit = bridge.getEconomyState().units.find((u) => u.owner === 1 && u.unitType === 'villager')!;
  // The player's unassigned worker remains idle. Isolate a credit-only write
  // after the economy, including an edit to an existing balance.
  let amount = 2;
  world.registerSystem({
    name: 'testFractionalPayment', phase: 'update',
    execute() {
      const work = world.getComponent(unit.id, 'gatherer')!;
      work.creditTenThousandths ??= {};
      work.creditTenThousandths.wood = amount++;
    },
  });
  bridge.step(100);
  expectChanges(bridge, 'gatherer', () => bridge.step(100));
});
