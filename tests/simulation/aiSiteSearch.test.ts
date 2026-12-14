// Keep expensive placement floods and builder reservations for construction
// the computer can actually ask for this decision. Read the shipped search
// through its own instrument and compare the resulting orders at admission.
import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { placementSearchInstrument } from '../../src/game/simulation/bridge/aiSitePlacement';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';
import { createBuildingCombatState } from '../../src/game/simulation/prototypeBuildingRules';
import { buildingFootprint } from '../../src/game/simulation/bridge/pureHelpers';
import { buildingCombatStatesCodec, constructionStatesCodec, TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { getReplayWorldContext } from '../../src/game/simulation/replay/replayWorldContext';
import { BUILDER_WALK_SEEDS, BUILDER_WALK_SITE } from '../../src/game/simulation/fixtures/aiBuilderWalk';
import { findPlacementAnchorNear } from '../../src/game/simulation/bridge/placementSearch';
import { describeOrder, observeBuilderOrders } from './builderWalkProbe';

function opening(seed: string, ticks: number) {
  const bridge = createSimulationBridge(seed);
  const orders = observeBuilderOrders(bridge);
  const searches: number[] = [];
  const previous = placementSearchInstrument.search;
  try {
    placementSearchInstrument.search = (...args) => {
      searches.push(bridge.world.tick);
      return findPlacementAnchorNear(...args);
    };
    for (let tick = 0; tick < ticks; tick++) bridge.step(100);
  } finally {
    placementSearchInstrument.search = previous;
  }
  const placements = orders.filter((o) => o.owner === 2 && o.kind === 'placement');
  return { searches, placements, diagnostic: placements.map(describeOrder).join('\n') };
}

describe('the AI searches for sites it can build now', () => {
  it.each(['Aztecs', 'Incas', 'Mayans', 'Franks'])('skips denied buildings in the %s build order', (civilization) => {
    const bridge = createSimulationBridge('ai-castle-age-military-fixture', {
      civilizationsByOwner: new Map([[2, civilization]]), renderProjection: 'on-read', disableAiAttacks: true,
    });
    const initial = bridge.getEconomyState();
    bridge.world.runMaintenance(() => {
      for (const b of initial.buildings) {
        if (['stable', 'market', 'siege-workshop', 'monastery'].includes(b.buildingType)) {
          bridge.world.destroyEntity(b.id);
        }
      }
    });
    const orders = observeBuilderOrders(bridge);
    for (let i = 0; i < 600; i++) bridge.step(100);
    const planned = orders.filter(o => o.owner === 2 && o.kind === 'placement');
    const first = planned.find(o => o.buildingType === 'market' || o.buildingType === 'stable');
    expect(first, planned.map(describeOrder).join('\n')).toMatchObject({
      buildingType: civilization === 'Franks' ? 'stable' : 'market', refusal: null,
    });
  });

  it('skips the unaffordable Mill while the opening Barracks leaves only 25 wood', () => {
    const { searches, placements, diagnostic } = opening('aoe2-prototype', 360);
    expect(placements, diagnostic).toMatchObject([{ buildingType: 'barracks', refusal: null }]);
    // The Mill is still the saving target. It used to search every decision
    // from tick 30 to 330 despite being unable to buy it.
    expect(searches, diagnostic).toHaveLength(1);
  }, 60_000);

  it('moves a new site out of reach even when an enemy tower only covers the builder side', () => {
    const seed = BUILDER_WALK_SEEDS.placement;
    const fixture = createSimulationBridge(seed);
    const combat = createBuildingCombatState('watch-tower')!;
    const footprint = buildingFootprint('watch-tower');
    // The usual site starts at (34, 12). Its north edge is one cell
    // beyond the tower's range, so a builder standing there is exposed.
    const tower = { x: 35, y: 12 - combat.attackRange - footprint.height };
    let id = -1;
    fixture.world.runMaintenance(() => {
      id = fixture.world.createEntity();
      fixture.world.addComponent(id, 'building', { owner: 1, buildingType: 'watch-tower' });
      fixture.world.addComponent(id, 'position', tower);
    });
    const savedGame = fixture.saveGame();
    worldStateOf(savedGame)[buildingCombatStatesCodec.slot] = [
      ...codecSlotValue(savedGame, buildingCombatStatesCodec), [id, combat],
    ];
    const bridge = createSimulationBridge(seed, { savedGame });
    const orders = observeBuilderOrders(bridge);
    for (let tick = 0; tick < 6; tick++) bridge.step(100);
    const order = orders.find(o => o.kind === 'placement' && o.owner === 2);
    expect(order).toMatchObject({ buildingType: 'barracks', refusal: null });
    const site = order!.site;
    const dx = Math.max(0, site.x - tower.x - footprint.width + 1, tower.x - site.x - site.width + 1);
    const dy = Math.max(0, site.y - tower.y - footprint.height + 1, tower.y - site.y - site.height + 1);
    expect(dx + dy).toBeGreaterThan(combat.attackRange + 1);

    for (const legacy of [false, true]) {
      const checkpoint = structuredClone(savedGame);
      if (legacy) delete worldStateOf(checkpoint)[TIER_3_SLOTS.pendingHumanCommands];
      const replay = createReplayWorldOnly(checkpoint.worldSnapshot);
      replay.step();
      const place = getReplayWorldContext(replay)?.pendingCommands.find(c => c.type === 'building.placeConfirm');
      expect(place).toMatchObject({
        data: { buildingType: 'barracks', position: legacy ? BUILDER_WALK_SITE : { x: site.x, y: site.y } },
      });
    }
  });

  it('keeps the Nomad Town Center builder assigned when a House also needs a crew', () => {
    // The nearest villager is the same for both sites. Leave the existing
    // House unfinished to exercise both branches in the first decision.
    const seed = BUILDER_WALK_SEEDS.nomad;
    const fixture = createSimulationBridge(seed);
    const house = fixture.getEconomyState().buildings.find((b) => b.owner === 2 && b.buildingType === 'house')!;
    const savedGame = fixture.saveGame();
    if (!('state' in savedGame.worldSnapshot)) throw new Error('Missing game state');
    savedGame.worldSnapshot.state[constructionStatesCodec.slot] = constructionStatesCodec.serialize(
      new Map([[house.id, {
        isComplete: false, buildProgressTicks: 1, totalBuildTicks: 250,
        populationProvided: 5, width: house.footprintWidth, height: house.footprintHeight,
      }]]),
    );
    const bridge = createSimulationBridge(seed, { savedGame });
    const orders = observeBuilderOrders(bridge);
    for (let tick = 0; tick < 5; tick++) bridge.step(100);
    expect(orders, orders.map(describeOrder).join('\n')).toMatchObject([
      { kind: 'placement', buildingType: 'town-center', builderAvailable: true, refusal: null },
      { kind: 'crew', buildingType: 'house', builderAvailable: true },
    ]);
    expect(orders[0]!.builderId).not.toBe(orders[1]!.builderId);
    expect(bridge.getDebugSnapshot().unitPaths.filter((p) => p.commandType === 'build')).toHaveLength(2);
  });

  it('avoids a locked Watch Tower and searches only while a villager can build', () => {
    const { searches, placements, diagnostic } = opening('ai-under-raid-fixture', 90);
    // Dark Age under a close raid (within RAID_RADIUS 8): spec §13.2 reserves
    // every nearby villager for Town Center shelter before construction runs,
    // so neither a locked Watch Tower nor a House triggers a placement search.
    expect(placements, diagnostic).toEqual([]);
    expect(searches, diagnostic).toHaveLength(0);
  });
});
