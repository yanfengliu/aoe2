// A player sending a Villager straight to the near side should not see it
// turn onto the long route to the north edge. Check the occupied cells on
// the approach and after work begins, through ordinary player orders.
import type { Position } from 'civ-engine';
import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { gathererOf, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';

it.each(['berry-bush', 'gold-mine', 'stone-mine', 'farm', 'tree', 'sheep'])(
  'takes three steps from the west to the %s, then stays in place',
  kind => {
    const game = createSimulationBridge('shared-gathering-' + kind + '-fixture', { renderProjection: 'on-read' });
    const id = villagerIdsOf(game, 1)[0]!;
    const position = () => game.world.getComponent<Position>(id, 'position')!;
    game.selectEntityById(id);
    expect(game.issueMoveCommand(10, 16)).toBe(true);
    expect(stepUntil(game, () => position().x === 10 && position().y === 16, 130)).toBe(true);
    expect(game.issueContextCommand(14, 16)).toBe(true);
    const path: string[] = [];
    expect(stepUntil(game, () => {
      const cell = `${String(position().x)},${String(position().y)}`;
      if (path.at(-1) !== cell) path.push(cell);
      return gathererOf(game, id).task === 'gathering';
    }, 150)).toBe(true);
    expect(path).toEqual(['10,16', '11,16', '12,16', '13,16']);
    expect(stepUntil(game, () => {
      expect(position()).toEqual({ x: 13, y: 16 });
      return gathererOf(game, id).carriedAmount > 0;
    }, 120)).toBe(true);
  },
);

function coast(kind: 'stone-mine' | 'sheep' = 'stone-mine') {
  const seed = 'naval-fixture';
  const scenario = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario: {
    ...scenario,
    spawns: [
      ownedSpawn('town-center', 1, 3, 3, { vision: 8 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 6 }),
      ownedSpawn('dock', 1, 11, 8, { vision: 6 }),
      ownedSpawn('fishing-ship', 1, 20, 10, { vision: 6 }),
      gaiaSpawn('fish', 17, 10, { amount: 100 }),
      ownedSpawn('villager', 1, 7, 14, { vision: 8 }),
      ownedSpawn('villager', 1, 7, 14, { vision: 8 }),
      gaiaSpawn('gold-mine', 9, 16, { amount: 140 }),
      // An equally close north edge takes a two-step detour round the trees.
      gaiaSpawn('tree', 8, 14, { amount: 100 }),
      gaiaSpawn('tree', 8, 15, { amount: 100 }),
      kind === 'sheep' ? ownedSpawn(kind, 1, 5, 16, { amount: 100 }) : gaiaSpawn(kind, 5, 16, { amount: 140 }),
    ],
  } }).saveGame();
  return createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
}

function arrival(game: Bridge, id: number): Position {
  expect(stepUntil(game, () => gathererOf(game, id).task === 'gathering', 200)).toBe(true);
  return game.world.getComponent<Position>(id, 'position')!;
}

it('takes the shorter walk past an obstacle even when both edges are reachable', () => {
  const game = coast();
  const id = villagerIdsOf(game, 1)[0]!;
  game.selectEntityById(id);
  expect(game.issueContextCommand(9, 16)).toBe(true);
  expect(arrival(game, id)).toEqual({ x: 8, y: 16 });
});

it.each(['stone-mine', 'sheep'] as const)('keeps the two equal approaches to a %s across a reload', kind => {
  const game = coast(kind);
  const ids = villagerIdsOf(game, 1);
  game.selectUnitsByIds(ids);
  expect(game.issueContextCommand(5, 16)).toBe(true);
  for (let n = 0; n < 15; n++) game.step(100);
  const loaded = createSimulationBridge('naval-fixture', { savedGame: game.saveGame(), renderProjection: 'on-read' });
  const edges = ids.map(id => arrival(game, id));
  expect(edges).toEqual(expect.arrayContaining([{ x: 6, y: 16 }, { x: 5, y: 15 }]));
  expect(ids.map(id => arrival(loaded, id))).toEqual(edges);
});

it('works a shoal on the near side when approaching by sea from the east', () => {
  const game = coast();
  const id = game.getEconomyState().units.find(u => u.unitType === 'fishing-ship')!.id;
  game.selectEntityById(id);
  expect(game.issueContextCommand(17, 10)).toBe(true);
  expect(arrival(game, id)).toEqual({ x: 18, y: 10 });
});
