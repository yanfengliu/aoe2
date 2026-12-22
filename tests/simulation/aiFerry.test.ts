// The AI ferry (spec §5.4 Islands). Cover the entire crossing, from an
// absent Dock to a landing, including a second trip for a larger army.

import { describe, it, expect, vi } from 'vitest';

import { createFerryRoutes } from '../../src/game/simulation/bridge/systems/aiFerryPhase';
import { playerResourcesCodec, populationCodec, researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import type { ResearchableTechnologyType, UnitComponent } from '../../src/game/simulation/types';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { stepBridgeUntil } from './createSimulationBridge.helpers';
import { betterBuilders, describeOrder, observeBuilderOrders } from './builderWalkProbe';

type Bridge = ReturnType<typeof createSimulationBridge>;

const WEST_ISLAND_MAX_X = 21;

function setTerrain(world: Bridge['world'], x: number, y: number, kind: 'forest' | 'water'): void {
  const tile = [...world.query('terrain', 'position')].find((id) => {
    const p = world.getComponent<{ x: number; y: number }>(id, 'position');
    return p?.x === x && p.y === y;
  })!;
  world.runMaintenance(() => world.setComponent(tile, 'terrain', { kind, buildable: false, elevation: 0 }));
}

function blockGround(
  world: Bridge['world'], x: number, y: number, barrier: 'forest' | 'gold-mine' | 'stone-wall' | 'fish-trap',
): void {
  if (barrier === 'forest') return setTerrain(world, x, y, barrier);
  world.runMaintenance(() => {
    const id = world.createEntity();
    if (barrier === 'gold-mine') {
      world.addComponent(id, 'resource', { resourceType: barrier, amount: 800, maxAmount: 800, owner: null, baseOwner: null });
    } else {
      world.addComponent(id, 'building', { owner: 2, buildingType: barrier });
    }
    world.setPosition(id, { x, y });
  });
}

function clearPickup(fixture: Bridge): void {
  const dock = fixture.getEconomyState().buildings.find(b => b.buildingType === 'dock')!;
  fixture.world.runMaintenance(() => fixture.world.setPosition(dock.id, { x: 30, y: 6 }));
}

function saveWithWood(fixture: Bridge, wood: number, stone?: number) {
  const saved = fixture.saveGame();
  if (!('state' in saved.worldSnapshot)) throw new Error('Missing game state');
  const stock = fixture.getEconomyState().playerResources;
  saved.worldSnapshot.state[playerResourcesCodec.slot] = playerResourcesCodec.serialize(new Map([
    [1, stock[1]!],
    [2, { ...stock[2]!, wood, stone: stone ?? stock[2]!.stone }],
  ]));
  return { savedGame: saved, state: saved.worldSnapshot.state };
}

function aiMilitiaAshoreWest(bridge: Bridge): boolean {
  return bridge
    .getEconomyState()
    .units.some(
      (u) => u.owner === 2 && u.unitType === 'militia' && u.x <= WEST_ISLAND_MAX_X,
    );
}

describe('AI ferry across open water', () => {
  it.each([29, 22])('steers around Fish Traps blocking the approach at x=%i', x => {
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed);
    clearPickup(fixture);
    for (let y = 13; y <= 17; y++) blockGround(fixture.world, x, y, 'fish-trap');
    const bridge = createSimulationBridge(seed, { savedGame: fixture.saveGame(), renderProjection: 'on-read' });
    const ship = bridge.getEconomyState().units.find(u => u.unitType === 'transport-ship')!;
    expect(bridge.isCellPassableForUnit(ship.id, x, 15)).toBe(false);
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 550 })).toBe(true);
  });

  it('boards, sails, unloads on the far island, and its militia march ashore', () => {
    const bridge = createSimulationBridge('ai-ferry-fixture');
    const ship = bridge.getEconomyState().units.find(u => u.unitType === 'transport-ship')!;
    // The Dock covers the three nearest pickup cells at y=14..16.
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    expect(bridge.getDebugSnapshot().unitPaths.find(p => p.id === ship.id))
      .toMatchObject({ commandType: 'move', toX: 29, toY: 13 });
    expect(
      stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 4000 }),
    ).toBe(true);
  }, 180_000);

  it.each(['forest', 'gold-mine'] as const)('lands where both soldiers can walk inland past a U of %s', (barrier) => {
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed, { renderProjection: 'on-read' });
    // The mine version leaves the underlying grass unchanged.
    // It is dry and large enough to disembark. Success means walking inland.
    for (let y = 13; y <= 18; y++) {
      for (let x = 19; x <= 21; x++) {
        if (x === 19 || y === 13 || y === 18) blockGround(fixture.world, x, y, barrier);
      }
    }
    const b = createSimulationBridge(seed, { savedGame: fixture.saveGame(), renderProjection: 'on-read' });
    expect(stepBridgeUntil(b, () => b.getEconomyState().units.filter(
      u => u.owner === 2 && u.unitType === 'militia' && u.x < 19,
    ).length === 2, { maxSteps: 340 })).toBe(true);
  });

  it.each([
    { owner: 2, landingY: 15 },
    { owner: 1, landingY: 12 },
  ])('uses the embarked army’s gate access after loading a save with a gate owned by $owner', ({ owner, landingY }) => {
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed);
    clearPickup(fixture);
    const { world } = fixture;
    // One gate is the only way from the closest beach to the Town Center.
    for (let y = 13; y <= 18; y++) {
      for (let x = 19; x <= 21; x++) {
        if (x === 19 && y === 15) continue;
        if (x === 19 || y === 13 || y === 18) blockGround(world, x, y, 'gold-mine');
      }
    }
    world.runMaintenance(() => {
      const gate = world.createEntity();
      world.addComponent(gate, 'building', { owner, buildingType: 'stone-gate' });
      world.setPosition(gate, { x: 19, y: 15 });
    });
    const boarding = createSimulationBridge(seed, { savedGame: fixture.saveGame() });
    for (let tick = 0; tick < 5; tick++) boarding.step(100);
    expect(boarding.getEconomyState().units.filter(u => u.unitType === 'militia')).toHaveLength(2);
    const walking = createSimulationBridge(seed, { savedGame: boarding.saveGame(), renderProjection: 'on-read' });
    const troops = () => walking.getEconomyState().units.filter(u => u.unitType === 'militia');
    const ship = walking.getEconomyState().units.find(u => u.unitType === 'transport-ship')!;
    for (let tick = 0; tick < 260 && troops().length; tick++) {
      const crew = troops();
      const at = walking.world.getComponent(ship.id, 'position')!;
      walking.step(100);
      for (const u of crew) {
        if (!walking.world.getComponent(u.id, 'position')) expect(Math.abs(at.x - u.x) + Math.abs(at.y - u.y)).toBe(1);
      }
    }
    expect(troops()).toHaveLength(0);
    const bridge = createSimulationBridge(seed, { savedGame: walking.saveGame() });
    expect(stepBridgeUntil(bridge, () => bridge.getDebugSnapshot().unitPaths.some(p =>
      p.id === ship.id && p.toX === 22), { maxSteps: 90 })).toBe(true);
    expect(bridge.getDebugSnapshot().unitPaths.find(p => p.id === ship.id))
      .toMatchObject({ commandType: 'move', toX: 22, toY: landingY });
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 340 })).toBe(true);
  });

  it.each(['forest', 'stone-wall'] as const)('bypasses a pickup enclosed by %s', (barrier) => {
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed, { renderProjection: 'on-read' });
    for (let y = 12; y <= 19; y++) {
      for (let x = 30; x <= 34; x++) {
        if (x === 34 || y === 12 || y === 19) blockGround(fixture.world, x, y, barrier);
      }
    }
    const bridge = createSimulationBridge(seed, { savedGame: fixture.saveGame(), renderProjection: 'on-read' });
    const ship = bridge.getEconomyState().units.find((unit) => unit.unitType === 'transport-ship')!;
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    expect(bridge.getDebugSnapshot().unitPaths.find((p) => p.id === ship.id))
      .toMatchObject({ commandType: 'move', toX: 29, toY: 11 });
    expect(bridge.getEconomyState().units.filter((unit) => unit.unitType === 'militia')).toHaveLength(2);
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 340 })).toBe(true);
  });

  it('collects the reachable group even when the first soldiers have no path to the sea', () => {
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const { world } = fixture;
    // The first two soldiers share a landmass with the third, but the
    // forest around their clearing has no opening onto the coast.
    for (const x of [36, 37]) {
      setTerrain(world, x, 17, 'forest');
      setTerrain(world, x, 19, 'forest');
    }
    setTerrain(world, 35, 18, 'forest');
    setTerrain(world, 38, 18, 'forest');
    const third = fixture.getEconomyState().units.find((u) => u.owner === 2 && u.unitType === 'villager')!;
    const unit = world.getComponent<UnitComponent>(third.id, 'unit')!;
    world.runMaintenance(() => world.setComponent(third.id, 'unit', { ...unit, unitType: 'militia' }));
    const bridge = createSimulationBridge(seed, { savedGame: fixture.saveGame(), renderProjection: 'on-read' });
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 400 })).toBe(true);
    expect(bridge.getEconomyState().units.find((u) => u.id === third.id)?.x).toBeLessThanOrEqual(WEST_ISLAND_MAX_X);
  });

  it('rebuilds a lost Dock on the shore with a villager, then lands troops across the channel', () => {
    const bridge = createSimulationBridge('ai-ferry-train-fixture');
    const dock = bridge.getEconomyState().buildings.find((b) => b.owner === 2 && b.buildingType === 'dock')!;
    bridge.world.runMaintenance(() => bridge.world.destroyEntity(dock.id));
    const orders = observeBuilderOrders(bridge);
    expect(stepBridgeUntil(bridge, () => orders.length > 0, { maxSteps: 30 })).toBe(true);
    const first = orders[0]!;
    expect(first, describeOrder(first)).toMatchObject({
      kind: 'placement', buildingType: 'dock', builderAvailable: true, refusal: null,
    });
    expect(betterBuilders(first), describeOrder(first)).toEqual([]);
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 5000 })).toBe(true);
    expect(orders.filter((o) => o.kind === 'placement' && o.buildingType === 'dock')).toHaveLength(1);
    expect(bridge.getEconomyState().buildings.filter((b) => b.owner === 2 && b.buildingType === 'dock'))
      .toMatchObject([{ isComplete: true }]);
  }, 120_000);

  it('returns to collect troops beyond one hold while the first wave marches', () => {
    // Six militia, the Feudal threshold of five and a five-seat ship.
    // The last unit used to get a land order as soon as the first landed.
    const bridge = createSimulationBridge('ai-ferry-train-fixture');
    const { world } = bridge;
    const villager = bridge.getEconomyState().units.find((u) => u.owner === 2 && u.unitType === 'villager')!;
    const unit = world.getComponent<UnitComponent>(villager.id, 'unit')!;
    world.runMaintenance(() => world.setComponent(villager.id, 'unit', { ...unit, unitType: 'militia' }));

    const landed = new Set<number>();
    let returned = false;
    let firstWaveMarched = false;
    for (let tick = 1; tick <= 1_200 && landed.size < 6; tick++) {
      bridge.step(100);
      if (tick % 10 !== 0) continue;
      for (const u of bridge.getEconomyState().units) {
        if (u.owner !== 2) continue;
        if (u.unitType === 'militia' && u.x <= WEST_ISLAND_MAX_X) {
          landed.add(u.id);
          if (landed.size < 6 && u.x < WEST_ISLAND_MAX_X - 3) firstWaveMarched = true;
        }
        if (u.unitType === 'transport-ship' && landed.size >= 5 && u.x >= 27) returned = true;
      }
    }
    expect(returned, 'the ship never returned to the departure coast').toBe(true);
    expect(firstWaveMarched, 'the first wave waited on the beach for the ship').toBe(true);
    expect(landed.size).toBe(6);
  }, 120_000);

  it('keeps the economy building while the Transport Ship is still locked', () => {
    const bridge = createSimulationBridge('ai-ferry-fixture');
    const start = bridge.getEconomyState();
    const dock = start.buildings.find((b) => b.owner === 2 && b.buildingType === 'dock')!;
    const ship = start.units.find((u) => u.owner === 2 && u.unitType === 'transport-ship')!;
    bridge.world.runMaintenance(() => {
      bridge.world.destroyEntity(dock.id);
      bridge.world.destroyEntity(ship.id);
    });
    const orders = observeBuilderOrders(bridge);
    expect(stepBridgeUntil(bridge, () => orders.length > 0, { maxSteps: 30 })).toBe(true);
    expect(orders[0]).toMatchObject({ kind: 'placement', buildingType: 'house', refusal: null });
  });

  it.each([
    { demand: 'a sale for Castle Age', range: true, carts: false, replaceDock: false },
    { demand: 'a Trade Cart', range: false, carts: true, replaceDock: false },
    { demand: 'a sale and cart sharing one surplus', range: true, carts: true, replaceDock: true },
  ])('protects ferry wood from $demand and keeps training villagers', ({ range, carts, replaceDock }) => {
    const seed = 'ai-ferry-train-fixture';
    const fixture = createSimulationBridge(seed);
    const { world } = fixture;
    // A second Feudal building qualifies for Castle Age, triggering a
    // Market sale. A foreign Market gives the Trade Cart a destination.
    const dock = fixture.getEconomyState().buildings.find(b => b.buildingType === 'dock')!;
    world.runMaintenance(() => {
      const add = (owner: number, buildingType: 'market' | 'archery-range', x: number, y: number) => {
        const id = world.createEntity();
        world.addComponent(id, 'building', { owner, buildingType });
        world.setPosition(id, { x, y });
      };
      add(2, 'market', 38, 12);
      if (range) add(2, 'archery-range', 41, 11);
      if (carts) add(1, 'market', 12, 8);
      if (replaceDock) world.destroyEntity(dock.id);
    });
    // A replacement Dock and ship need 150 + 125 wood. The 100 left
    // covers one of the two competing purchases in the same decision.
    const { savedGame } = replaceDock ? saveWithWood(fixture, 375, 0) : saveWithWood(fixture, 120);
    const bridge = createSimulationBridge(seed, { savedGame });
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    const { buildings, playerResources } = bridge.getEconomyState();
    expect(playerResources[2]?.wood).toBe(replaceDock ? 125 : 120);
    expect(buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')?.queue)
      .toMatchObject([{ unitType: 'villager' }]);
    expect(buildings.find(b => b.owner === 2 && b.buildingType === 'dock')?.queue).toHaveLength(0);
    if (replaceDock) {
      // No trees remain in this fixture. The reserve must last through
      // the rebuild and buy the ship when the Dock is ready.
      expect(stepBridgeUntil(bridge, () => bridge.getEconomyState().buildings.some(
        b => b.owner === 2 && b.buildingType === 'dock' && b.queue.some(q => q.unitType === 'transport-ship'),
      ), { maxSteps: 1500 })).toBe(true);
    }
  });

  it('buys population space before spending its last wood on a ship that cannot launch', () => {
    const seed = 'ai-ferry-train-fixture';
    const fixture = createSimulationBridge(seed);
    const { buildings } = fixture.getEconomyState();
    fixture.world.runMaintenance(() => {
      for (const b of buildings) if (b.buildingType === 'house') fixture.world.destroyEntity(b.id);
    });
    const { savedGame, state } = saveWithWood(fixture, 125);
    state[populationCodec.slot] = populationCodec.serialize(new Map([
      [1, fixture.getPopulationState(1)],
      [2, { ...fixture.getPopulationState(2), rawSupply: 5, cap: 5 }],
    ]));
    const bridge = createSimulationBridge(seed, { savedGame });
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    const after = bridge.getEconomyState();
    expect(after.buildings.filter(b => b.owner === 2 && b.buildingType === 'house')).toHaveLength(1);
    expect(after.playerResources[2]?.wood).toBe(100);
  });

  it('buys the Transport Ship at the owner’s discounted price', () => {
    // Grant Shipwright directly so this is a pricing test, independent
    // of the AI's technology choices. The Dock charges 100 wood, not 125.
    const seed = 'ai-ferry-train-fixture';
    const fixture = createSimulationBridge(seed);
    const { savedGame, state } = saveWithWood(fixture, 100);
    state[researchedTechnologiesCodec.slot] = researchedTechnologiesCodec.serialize(
      new Map([[2, new Set<ResearchableTechnologyType>(['shipwright'])]]),
    );
    const bridge = createSimulationBridge(seed, { savedGame });
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    const { buildings, playerResources } = bridge.getEconomyState();
    const dock = buildings.find((b) => b.owner === 2 && b.buildingType === 'dock')!;
    expect(dock.queue.map((entry) => entry.unitType)).toEqual(['transport-ship']);
    expect(playerResources[2]?.wood).toBe(0);
  });

  it('trains the Transport Ship itself when it has a Dock but no ship', () => {
    const bridge = createSimulationBridge('ai-ferry-train-fixture');
    expect(
      stepBridgeUntil(
        bridge,
        () => bridge
          .getEconomyState()
          .units.some((u) => u.owner === 2 && u.unitType === 'transport-ship'),
        { maxSteps: 1500 },
      ),
    ).toBe(true);
    expect(
      stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 5000 }),
    ).toBe(true);
  }, 240_000);
});

describe('water crossings', () => {
  it('sails toward water even when a forest touches the landing beach', () => {
    // Move the Dock off the direct pickup so the landing is at (21,15).
    // Its first blocked neighbor is forest. The channel is east at (22,15).
    const seed = 'ai-ferry-fixture';
    const fixture = createSimulationBridge(seed);
    clearPickup(fixture);
    setTerrain(fixture.world, 21, 14, 'forest');
    const bridge = createSimulationBridge(seed, { savedGame: fixture.saveGame() });
    const ship = bridge.getEconomyState().units.find((u) => u.unitType === 'transport-ship')!;
    expect(stepBridgeUntil(bridge, () => bridge.getDebugSnapshot().unitPaths.some(p =>
      p.id === ship.id && p.toX === 22), { maxSteps: 260 })).toBe(true);
    const path = bridge.getDebugSnapshot().unitPaths.find((entry) => entry.id === ship.id);
    expect(path).toMatchObject({ commandType: 'move', toX: 22, toY: 15 });
    expect(stepBridgeUntil(bridge, () => aiMilitiaAshoreWest(bridge), { maxSteps: 300 })).toBe(true);
  });

  it('indexes terrain lazily once per world and chooses a usable beach on the destination island', () => {
    const { world } = createSimulationBridge('ai-ferry-fixture');
    const query = vi.spyOn(world, 'query');
    try {
      const routes = createFerryRoutes(world);
      expect(query).not.toHaveBeenCalled();
      const west = routes.islandAt({ x: 8, y: 16 });
      const east = routes.islandAt({ x: 40, y: 16 });
      expect(west).toBeGreaterThan(0);
      expect(east).toBeGreaterThan(0);
      expect(west).not.toBe(east);
      const ship = { x: 28, y: 15 };
      expect(routes.islandAt(ship)).toBe(0);
      const straight = { beach: { x: 21, y: 15 }, approach: { x: 22, y: 15 } };
      expect(routes.nearestLanding(ship, west, () => true)).toEqual(straight);
      // A forest on the nearest beach makes it unsuitable until felled.
      expect(routes.nearestLanding(ship, west, (_x, y) => y > 15)).toEqual({
        beach: { x: 21, y: 16 }, approach: { x: 22, y: 16 },
      });
      expect(routes.nearestLanding(ship, west, () => false)).toBeNull();
      expect(routes.nearestLanding(ship, west, () => true)).toEqual(straight);
      expect(query.mock.calls.filter((args) => args.includes('terrain'))).toHaveLength(1);
    } finally {
      query.mockRestore();
    }
  });

  it('does not send a ship to an island inaccessible from its body of water', () => {
    const { world } = createSimulationBridge('ai-ferry-fixture');
    const lake = { x: 40, y: 6 };
    setTerrain(world, lake.x, lake.y, 'water');
    const routes = createFerryRoutes(world);
    const west = routes.islandAt({ x: 8, y: 16 });
    const east = routes.islandAt({ x: 40, y: 16 });
    expect(routes.nearestLanding(lake, west, () => true)).toBeNull();
    expect(routes.nearestLanding(lake, east, () => true)).toBeTruthy();
  });
});

describe('the Islands map', () => {
  it('boots two starts on separate land masses with open sea between', () => {
    const bridge = createSimulationBridge('islands');
    const townCenters = bridge
      .getEconomyState()
      .buildings.filter((b) => b.buildingType === 'town-center');
    expect(townCenters).toHaveLength(2);
    const [west, east] = [...townCenters].sort((a, b) => a.x - b.x);
    // A straight walk between the two must cross water: every land route is
    // severed, which is the map's whole identity.
    const water = bridge
      .getRenderState()
      .entities.filter((e) => e.layer === 'terrain' && e.entityType === 'water');
    expect(water.length).toBeGreaterThan(100);
    const columns = new Set(water.map((e) => e.x));
    // At least one full water column separates the islands.
    let severed = false;
    for (let x = west!.x + 1; x < east!.x; x += 1) {
      if (columns.has(x)) { severed = true; break; }
    }
    expect(severed).toBe(true);
  });
});
