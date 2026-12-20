import { expect, it } from 'vitest';

import { playerResourcesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createAiPlannerFixture } from '../../src/game/simulation/fixtures/ai/plannerAndMonk';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';
import type { PlayerResources } from '../../src/game/simulation/types';

// Isolate the choice in the all-computer opening. The wood arrives
// while the next two villagers are already paid for.
function miningVillage(extra: number, wood: number) {
  const seed = 'ai-planner-fixture';
  const scenario = createAiPlannerFixture(seed);
  scenario.starts[1]!.startingResources = { food: 150, wood: 0, gold: 0, stone: 200 };
  for (const [i, type] of (['barracks', 'mill', 'lumber-camp', 'house'] as const).entries()) {
    scenario.spawns.push(ownedSpawn(type, 2, 20 + i * 4, 9, { vision: 6 }));
  }
  for (let i = 0; i < extra; i++) scenario.spawns.push(ownedSpawn('villager', 2, 28 + i, 26, { vision: 5 }));
  const vision = new LayeredVisibilityMap(scenario.width, scenario.height);
  const start = createWorld(seed, vision, undefined, 'live', { scenario });
  const initial = createSimulationBridge(seed, { savedGame: start.saveGame(), renderProjection: 'on-read' });
  for (let i = 0; i < 40; i++) initial.step(100);
  const tc = initial.getEconomyState().buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!;
  expect(tc.queue.map(q => q.unitType)).toEqual(['villager', 'villager']);
  const save = JSON.parse(JSON.stringify(initial.saveGame())) as ReturnType<typeof initial.saveGame>;
  const state = (save.worldSnapshot as { state: Record<string, unknown> }).state;
  const purses = state[playerResourcesCodec.slot] as [number, PlayerResources][];
  purses.find(([owner]) => owner === 2)![1].wood = wood;
  const game = createSimulationBridge(seed, { savedGame: save, renderProjection: 'on-read' });
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.step(100);
    return game.getEconomyState().buildings.filter(b => b.owner === 2 && !b.isComplete).map(b => b.buildingType);
  };
  return advance;
}

it('keeps enough wood for the House the queued Villagers will need without building it early', () => {
  const advance = miningVillage(2, 100);
  expect(advance(35)).toEqual([]);
  expect(advance(465)).toContain('house');
});

it('allows a Mining Camp if housing or wood will cover the queue', () => {
  expect(miningVillage(2, 125)(35)).toEqual(['mining-camp']);
  expect(miningVillage(1, 100)(35)).toEqual(['mining-camp']);
});
