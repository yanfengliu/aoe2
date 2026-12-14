// A teammate visiting an Islands base used to ring the town bell and request
// a Watch Tower. Test the production sighting scan and defence phase, including
// a raid covered by an allied villager with a lower entity id.
import { describe, expect, it } from 'vitest';

import { aiStatesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { findBaseSighting } from '../../src/game/simulation/bridge/systems/aiSystem';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { codecSlotValue } from './saveBlobTestUtils';

const sides = new Map([[1, 1], [2, 1], [3, 2], [4, 2]]);
const defender = 2;

function visit(teamsByOwner: Map<number, number>, withRaider = false) {
  const bridge = createSimulationBridge('islands', {
    playerCount: 4,
    teamsByOwner,
    disableAiForOwners: new Set([3, 4]),
  });
  const { buildings, units, resources } = bridge.getEconomyState();
  expect(resources.some((r) => r.owner === null && r.resourceType === 'boar'
    && bridge.isCellVisibleForOwner(defender, r.x, r.y))).toBe(true);
  const home = buildings.find((b) => b.owner === defender && b.buildingType === 'town-center')!;
  const visitor = units.find((u) => u.owner === 1 && u.unitType === 'villager')!;
  const first = { x: home.x + 4, y: home.y + 1 };
  const second = { x: first.x, y: first.y + 1 };
  bridge.world.setPosition(visitor.id, first);
  if (withRaider) {
    const raider = units.find((u) => u.owner === 3 && u.unitType === 'villager')!;
    expect(raider.id).toBeGreaterThan(visitor.id);
    bridge.world.setPosition(raider.id, second);
  }

  // The first decision records the sighting. Let its orders reach the
  // villagers beside the Town Center before inspecting the garrison.
  expect(stepBridgeUntil(bridge, () => bridge.world.tick >= 2, { maxSteps: 10 })).toBe(true);
  expect(bridge.isCellVisibleForOwner(defender, first.x, first.y)).toBe(true);
  expect(bridge.isCellVisibleForOwner(defender, second.x, second.y)).toBe(true);
  const state = new Map(codecSlotValue(bridge.saveGame(), aiStatesCodec)).get(defender)!;
  expect(state.lastDecisionTick).toBeGreaterThanOrEqual(0);
  const sheltered = bridge.getEconomyState().villagers.filter((v) => (
    v.owner === defender && v.task === 'garrisoned'
  ));
  return { state, sheltered, first, second };
}

describe('AI base sightings respect alliances', () => {
  it('keeps villagers working when another player on their side visits', () => {
    const { state, sheltered } = visit(sides);
    expect(state.lastEnemySightingTick).toBe(-1);
    expect(state.lastEnemySightingPosition).toBeNull();
    expect(sheltered).toHaveLength(0);
  });

  it('answers the very same visitor in a free-for-all', () => {
    const { state, sheltered, first } = visit(new Map());
    expect(state.lastEnemySightingPosition).toEqual(first);
    expect(sheltered.length).toBeGreaterThan(0);
  });

  it('skips the ally and responds to a simultaneous enemy sighting', () => {
    const { state, sheltered, second } = visit(sides, true);
    expect(state.lastEnemySightingPosition).toEqual(second);
    expect(sheltered.length).toBeGreaterThan(0);
  });

  it('distinguishes allied and hostile ships off the same coast', () => {
    const bridge = createSimulationBridge('naval-castle-age-fixture');
    const { buildings, units } = bridge.getEconomyState();
    const home = buildings.find((b) => b.owner === 1 && b.buildingType === 'town-center')!;
    const ship = units.find((u) => u.owner === 2 && u.unitType === 'galley')!;
    const water = { x: 14, y: 8 };
    bridge.world.setPosition(ship.id, water);
    const sight = (teams: Map<number, number>) => findBaseSighting(
      bridge.world,
      { isVisible: (owner, x, y) => typeof owner === 'number' && bridge.isCellVisibleForOwner(owner, x, y) },
      1, home.id, home, teams,
    );
    expect(sight(new Map())).toEqual(water);
    expect(sight(sides)).toBeNull();
  });
});
