import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { canGathererHarvest } from '../../src/game/simulation/gatherDomain';
import { terrainPassableForDomain } from '../../src/game/simulation/unitDomain';
import { isShoreFish } from '../../src/game/simulation/shoreFishing';
import type { TerrainComponent } from '../../src/game/simulation/types';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

type Bridge = ReturnType<typeof createSimulationBridge>;

describe('who can harvest what', () => {
  it('keeps a land villager off fish and a fishing ship off trees', () => {
    // A fish is FOOD, so nothing in the resource-kind filter stopped a villager
    // choosing one. It then walked to the shoreline and stood there forever,
    // which is what froze the AI's whole economy in a real match: its food
    // villagers pinned at the coast and its stockpile stopped moving.
    expect(canGathererHarvest('villager', 'fish')).toBe(false);
    expect(canGathererHarvest('villager', 'berry-bush')).toBe(true);
    expect(canGathererHarvest('villager', 'tree')).toBe(true);
    expect(canGathererHarvest('fishing-ship', 'fish')).toBe(true);
    expect(canGathererHarvest('fishing-ship', 'tree')).toBe(false);
    expect(canGathererHarvest('fishing-ship', 'berry-bush')).toBe(false);
  });
});

describe('an AI economy on a map with water', () => {
  it('keeps gathering instead of pinning its villagers at the shoreline', () => {
    // The regression this guards: on the default map the AI's resources stopped
    // changing entirely after roughly tick 6000, because villagers assigned to
    // fish walked to the coast and never arrived. The check is simply that the
    // stockpile keeps MOVING.
    const bridge: Bridge = createSimulationBridge('aoe2-prototype');
    const stockpileOf = (owner: number) => {
      const all = (bridge.world.getState('aoe2.playerResources')
        ?? []) as Array<[number, { food: number; wood: number; gold: number; stone: number }]>;
      const entry = all.find(([id]) => id === owner)?.[1];
      return entry ? entry.food + entry.wood + entry.gold + entry.stone : 0;
    };

    expect(stepBridgeUntil(bridge, () => bridge.getDebugSnapshot().tick >= 6000,
      { maxSteps: 6100 })).toBe(true);
    const atSixThousand = stockpileOf(2);

    // Step on, but tolerate the match ENDING first: this AI now conquers the
    // idle human around tick 8000 (measured 2026-08-24, after villagers learned
    // to fish the shore fed it faster), and once the match resolves the world
    // stops advancing. Insisting on tick 9000 made a stronger AI look like a
    // broken test.
    let previousTick = -1;
    for (let step = 0; step < 3_100; step += 1) {
      bridge.step(100);
      const tick = bridge.getDebugSnapshot().tick;
      if (tick === previousTick || tick >= 9000) break;
      previousTick = tick;
    }
    expect(bridge.getDebugSnapshot().tick).toBeGreaterThan(6000);
    const atNineThousand = stockpileOf(2);

    // NOTE: this passes on GOLD alone. Food and wood are still stalled by a
    // separate pathing defect; what it pins is that the stockpile is not
    // completely frozen, which is what a villager pinned at the shoreline did.
    expect(
      atNineThousand,
      `AI stockpile frozen at ${String(atSixThousand)} across the window`,
    ).not.toBe(atSixThousand);
  }, 180_000);

  it('never leaves a villager walking to a resource it cannot reach', () => {
    const bridge: Bridge = createSimulationBridge('aoe2-prototype');
    expect(stepBridgeUntil(bridge, () => bridge.getDebugSnapshot().tick >= 7000,
      { maxSteps: 7100 })).toBe(true);

    // A fish on the shore is legal. Check the actual terrain, including
    // unexplored cells, so an offshore destination still fails the test.
    const { world } = bridge;
    const land = new Set<number>();
    for (const tile of world.query('position', 'terrain')) {
      const at = world.getComponent(tile, 'position')!;
      const terrain = world.getComponent<TerrainComponent>(tile, 'terrain')!;
      if (terrainPassableForDomain(terrain.kind, 'land')) land.add(at.y * world.grid.width + at.x);
    }
    for (const unit of bridge.getEconomyState().units) {
      if (unit.unitType !== 'villager') continue;
      const gatherer = world.getComponent<{ targetResourceId: number | null }>(
        unit.id, 'gatherer',
      );
      const targetId = gatherer?.targetResourceId;
      if (targetId === null || targetId === undefined) continue;
      const target = bridge.getEconomyState().resources.find((r) => r.id === targetId);
      if (!target) continue;
      expect(
        canGathererHarvest('villager', target.resourceType, {
          onShore: target.resourceType === 'fish' && isShoreFish(target, (x, y) =>
            x >= 0 && x < world.grid.width && land.has(y * world.grid.width + x)),
        }),
        `villager ${String(unit.id)} was sent to a ${target.resourceType}`,
      ).toBe(true);
    }
  }, 180_000);
});

describe('an AI whose wild food runs out', () => {
  it('builds farms instead of starving', () => {
    // Berries and sheep are finite. Without farms the AI's food income falls to
    // zero the moment its opening patch is eaten, and it can never afford the
    // 800 food for Castle Age — which is exactly where every observed match
    // stalled: Feudal Age, food 14, forever.
    const bridge: Bridge = createSimulationBridge('aoe2-prototype');
    expect(stepBridgeUntil(
      bridge,
      () => bridge.getEconomyState().buildings.some(
        (building) => building.owner === 2 && building.buildingType === 'farm',
      ),
      { maxSteps: 14000 },
    ), 'the AI never built a farm').toBe(true);
  }, 300_000);

  it('keeps growing its villager force instead of losing it', () => {
    // Before these fixes the AI's villager count PEAKED around ten and then
    // fell as it spent food it could no longer replace. This is deliberately a
    // low bar. It catches an economy that stops replacing spent food.
    const bridge: Bridge = createSimulationBridge('aoe2-prototype');
    expect(stepBridgeUntil(
      bridge,
      () => bridge.getEconomyState().units
        .filter((unit) => unit.owner === 2 && unit.unitType === 'villager').length >= 15,
      // 20,000, from measurement: with DE build times (v0.3.187) the AI
      // reaches 15 villagers at tick 16,000 on this map, where 14,000 was
      // ample before — villagers spend far longer building, so the economy
      // grows to the same size later. Measured 10 at 5,000 and 10,000,
      // 14 at 15,000, 15 at 16,000.
      { maxSteps: 20000 },
    ), 'the AI never got past 14 villagers').toBe(true);
  }, 300_000);
});
