import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { worldStateOf } from './saveBlobTestUtils';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { gathererOf, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';

const seed = 'auto-mine-camp-fixture';

function place(b: Bridge, ids: number[], x: number, y: number, type: 'house' | 'mining-camp' | 'lumber-camp' | 'farm' = 'house') {
  expect(b.selectUnitsByIds(ids)).toBe(true);
  expect(b.beginBuildingPlacement(type)).toBe(true);
  expect(b.confirmBuildingPlacement(x, y)).toBe(true);
  b.step(100);
  const building = b.getEconomyState().buildings.find(s => s.x === x && s.y === y && s.buildingType === type);
  expect(building).toBeDefined();
  return building!.id;
}

function complete(b: Bridge, id: number) {
  return b.getEconomyState().buildings.find(s => s.id === id)?.isComplete;
}

function workingOn(b: Bridge, id: number) {
  return b.getRenderState().entities.filter(e => e.activeVerb === 'building' && e.workTarget?.id === id)
    .map(e => e.id).sort((a, b) => a - b);
}

function setup(x = 13) {
  const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const ids = villagerIdsOf(b, 1);
  const first = place(b, ids.slice(0, 2), 10, 14);
  for (let i = 0; i < 42; i++) b.step(100);
  const second = place(b, [ids[2]!], x, 14);
  return { b, ids, first, second };
}

function finish(b: Bridge, first: number) {
  expect(stepUntil(b, () => !!complete(b, first), 700)).toBe(true);
  b.step(100);
}

describe('free builders carry on nearby', () => {

  it('finishes before walking a queued waypoint and leaves the free builder to help', () => {
    const { b, ids, first, second } = setup();
    const [walker, helper] = ids;
    expect(b.selectUnitsByIds([walker!])).toBe(true);
    expect(b.issueMoveCommand(6, 21, { queue: true })).toBe(true);
    finish(b, first);
    expect(workingOn(b, first)).toEqual([]);
    expect(stepUntil(b, () => workingOn(b, second).includes(helper!), 80)).toBe(true);
    expect(workingOn(b, second)).not.toContain(walker!);
    expect(stepUntil(b, () => b.getEconomyState().units.some(u =>
      u.id === walker && u.x === 6 && u.y === 21), 300)).toBe(true);
    finish(b, second);
  });

  it('moves the entire finished crew to help and finishes the second site through a save', () => {
    const { b, ids, first, second } = setup();
    finish(b, first);
    expect(complete(b, second)).toBe(false);
    expect(workingOn(b, second)).toEqual(ids);
    const loaded = createSimulationBridge(seed, { savedGame: JSON.parse(JSON.stringify(b.saveGame())) });
    expect(workingOn(loaded, second)).toEqual(ids);
    for (const game of [b, loaded]) {
      finish(game, second);
      expect(game.countIdleVillagers()).toBe(ids.length);
    }
    expect(loaded.world.tick).toBe(b.world.tick);
  });

  it('can finish a nearby foundation with no builder left on it', () => {
    const { b, ids, first, second } = setup();
    expect(b.issueMoveCommand(6, 21)).toBe(true);
    finish(b, first);
    expect(workingOn(b, second)).toEqual(ids.slice(0, 2));
    finish(b, second);
  });

  it('finishes a staffed site before a closer unattended foundation and continues down the street', () => {
    const { b, ids, first, second } = setup(15);
    // A villager starts a closer foundation and returns to the first site.
    const spare = place(b, [ids[0]!], 10, 17);
    expect(b.issueContextCommandAtEntity(first)).toBe(true);
    finish(b, first);
    expect(workingOn(b, second)).toEqual(ids);
    finish(b, second);
    expect(workingOn(b, spare)).toEqual(ids);
    finish(b, spare);
    expect(b.countIdleVillagers()).toBe(ids.length);
  });

  it('ignores a cancelled Shift site and can still join a neighbour', () => {
    const { b, first, second, ids } = setup();
    const [builder] = ids;
    b.selectUnitsByIds([builder!]);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(20, 19, { queue: true })).toBe(true);
    b.step(100);
    b.clearSelection();
    const cancelled = b.getEconomyState().buildings.find(s => s.x === 20 && s.y === 19)!;
    expect(b.selectEntityById(cancelled.id)).toBe(true);
    expect(b.deleteSelectedEntity()).toBe(true);
    b.step(100);
    expect(complete(b, cancelled.id)).toBeUndefined();
    finish(b, first);
    expect(workingOn(b, second)).toEqual(ids);
  });

  it('replays the handoff from before completion without a second player command', () => {
    const { b, first, second } = setup();
    const replay = createReplayWorldOnly(structuredClone(b.world.serialize()));
    finish(b, first);
    expect(workingOn(b, second)).toHaveLength(3);
    finish(b, second);
    while (replay.tick < b.world.tick) replay.step();
    const key = 'aoe2.constructionStates';
    const expected = worldStateOf(b.saveGame())[key];
    expect(expected).toBeDefined();
    expect(worldStateOf({ worldSnapshot: replay.serialize() })[key]).toEqual(expected);
  });

  it('lets a manual interruption after a handoff stand', () => {
    const { b, ids, first, second } = setup();
    finish(b, first);
    b.selectUnitsByIds([ids[0]!]);
    expect(b.issueMoveCommand(5, 19)).toBe(true);
    b.step(100);
    expect(workingOn(b, second)).toEqual(ids.slice(1));
  });

  it('leaves a distant job to its own worker', () => {
    const { b, ids, first, second } = setup(23);
    finish(b, first);
    expect(workingOn(b, second)).toEqual(ids.slice(2));
    expect(b.countIdleVillagers()).toBe(2);
  });

  it('respects an explicit queued move even as the rest of the crew joins another site', () => {
    const { b, ids, first, second } = setup();
    b.selectUnitsByIds([ids[0]!]);
    expect(b.issueMoveCommand(5, 18, { queue: true })).toBe(true);
    finish(b, first);
    expect(workingOn(b, second)).toEqual(ids.slice(1));
    expect(stepUntil(b, () => {
      const u = b.getEconomyState().units.find(u => u.id === ids[0])!;
      return u.x === 5 && u.y === 18;
    }, 200)).toBe(true);
  });

  it('keeps a shift-placed building ahead of a nearer job', () => {
    const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const ids = villagerIdsOf(b, 1);
    b.selectUnitsByIds(ids.slice(0, 2));
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(10, 14, { queue: true })).toBe(true);
    expect(b.confirmBuildingPlacement(19, 19, { queue: true })).toBe(true);
    b.step(100);
    b.clearSelection();
    const houses = b.getEconomyState().buildings.filter(s => s.buildingType === 'house');
    const other = place(b, [ids[2]!], 13, 14);
    finish(b, houses.find(s => s.x === 10)!.id);
    expect(workingOn(b, other)).toEqual(ids.slice(2));
    expect(workingOn(b, houses.find(s => s.x === 19)!.id)).toEqual(ids.slice(0, 2));
  });

  it('keeps normal automatic mining ahead of construction help', () => {
    const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const ids = villagerIdsOf(b, 1);
    const camp = place(b, ids.slice(0, 2), 16, 15, 'mining-camp');
    for (let i = 0; i < 145; i++) b.step(100);
    const house = place(b, [ids[2]!], 16, 11);
    finish(b, camp);
    expect(workingOn(b, house)).toEqual(ids.slice(2));
    for (const id of ids.slice(0, 2)) expect(gathererOf(b, id).desiredResource).toBe('gold');
  });
});

describe('the job at the building itself', () => {
  it('sends a completed Lumber Camp crew to its nearby woodline', () => {
    const b = createSimulationBridge('shared-gathering-tree-fixture', { renderProjection: 'on-read' });
    const ids = villagerIdsOf(b, 1);
    const camp = place(b, ids, 11, 16, 'lumber-camp');
    finish(b, camp);
    const tree = b.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
    for (const id of ids) expect(gathererOf(b, id).targetResourceId).toBe(tree.id);
    expect(stepUntil(b, () => b.getRenderState().entities.some(e => e.activeVerb === 'chopping'), 150)).toBe(true);
  });

  it('leaves one worker farming a new field and sends the others to help', () => {
    const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const ids = villagerIdsOf(b, 1);
    const farm = place(b, ids.slice(0, 2), 10, 14, 'farm');
    const house = place(b, [ids[2]!], 13, 14);
    finish(b, farm);
    const farmers = ids.filter(id => gathererOf(b, id).targetResourceId === farm);
    expect(farmers).toHaveLength(1);
    expect(workingOn(b, house)).toEqual(ids.filter(id => !farmers.includes(id)));
    expect(stepUntil(b, () => b.getRenderState().entities.some(e => e.activeVerb === 'farming'), 200)).toBe(true);
  });
});
