import { World } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';
import { createWorldOccupancy } from '../../src/game/simulation/worldOccupancy';
import { createCellPassability } from '../../src/game/simulation/bridge/cellPassability';
import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { playerTeamsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import type { GameComponents, GameCommands, GameEvents } from '../../src/game/simulation/bridge/pureHelpers';

function buildLane() {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    gridWidth: 3, gridHeight: 1, seed: 'gate-query', tps: 10,
  });
  world.registerComponent('terrain');
  world.registerComponent('unit');
  world.registerComponent('building');
  const tiles = [[0, 1, 2].map(() => {
    const id = world.createEntity();
    world.addComponent(id, 'terrain', { kind: 'grass', buildable: true, elevation: 0 });
    return id;
  })];
  const walkers = [1, 2].map(owner => {
    const id = world.createEntity();
    world.addComponent(id, 'unit', { owner, unitType: 'villager' });
    return id;
  });
  const occupancy = createWorldOccupancy(3, 1);
  const accessor = new BridgeStateAccessor(() => world);
  const probe = createCellPassability({
    world, mapWidth: 3, mapHeight: 1, tiles, humanPlayerId: 1, worldOccupancy: occupancy, accessor,
  }).isCellPassableForUnit;
  function place(buildingType: 'palisade-gate' | 'stone-wall', owner: number) {
    const id = world.createEntity();
    world.addComponent(id, 'building', { buildingType, owner });
    occupancy.syncBuilding(id, { x: 1, y: 0 }, { width: 1, height: 1 });
    return id;
  }
  const walk = () => walkers.map(id => probe(id, 1, 0));
  return { world, walkers, probe, walk, occupancy, place, accessor };
}

describe('blocked-cell gate checks', () => {
  it('resolves an ordinary blocker once, then detects a new gate even in an overflow claim', () => {
    const { walk, occupancy, place, accessor } = buildLane();
    const wall = place('stone-wall', 1);
    const statuses = vi.spyOn(occupancy, 'getCellStatus');
    for (let attempt = 0; attempt < 25; attempt++) expect(walk()).toEqual([false, false]);
    expect(statuses.mock.calls.length).toBeLessThanOrEqual(1);
    const gate = place('palisade-gate', 1);
    expect(walk()).toEqual([true, false]);
    // A real gate must check the moving unit's current team on every query.
    const teams = accessor.get(playerTeamsCodec);
    teams.set(1, 4); teams.set(2, 4);
    expect(walk()).toEqual([true, true]);
    teams.set(2, 3);
    expect(walk()).toEqual([true, false]);
    occupancy.release(gate);
    expect(walk()).toEqual([false, false]);
    occupancy.release(wall);
    expect(walk()).toEqual([true, true]);
  });

  it('never borrows a non-gate result for a different world with colliding IDs', () => {
    const main = buildLane();
    const foreign = buildLane();
    main.place('stone-wall', 1);
    foreign.place('palisade-gate', 2);
    expect(main.walk()).toEqual([false, false]);
    expect(main.probe(foreign.walkers[1], 1, 0, foreign.world)).toBe(true);
    expect(main.walk()).toEqual([false, false]);
  });
});
