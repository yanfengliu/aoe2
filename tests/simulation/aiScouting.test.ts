import type { Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { visibilityStateFromSlots } from '../../src/game/simulation/bridge/visibilitySlots';
import type { UnitTransformComponent, WanderBoundsComponent } from '../../src/game/simulation/types';
import { asSchema2Blob } from './saveBlobTestUtils';

type Bridge = ReturnType<typeof createSimulationBridge>;

function vision({ world }: Bridge) {
  return LayeredVisibilityMap.fromState(visibilityStateFromSlots({
    'aoe2.visibility': world.getState('aoe2.visibility'),
    'aoe2.buildingVisibility': world.getState('aoe2.buildingVisibility'),
  }, name => new Error('Missing slot ' + name)));
}

function explored(game: Bridge, owner: number): number {
  const map = vision(game);
  let known = 0;
  for (let y = 0; y < game.world.grid.height; y++) {
    for (let x = 0; x < game.world.grid.width; x++) known += Number(map.isExplored(owner, x, y));
  }
  return known;
}

function walks({ pendingCommands }: Pick<Bridge, 'pendingCommands'>, ids: number[]) {
  return pendingCommands.flatMap(({ type, data }) => {
    const { unitId, target } = data as { unitId: number; target: Position };
    return type === 'unit.move' && ids.includes(unitId) ? [{ unitId, target }] : [];
  });
}

function scouts(game: Bridge, owner = 2) {
  return game.getEconomyState().units.filter(u => u.owner === owner && game.world.getComponent(u.id, 'wanderBounds'));
}

const seed = 'aoe2-canary';
const fast = { renderProjection: 'on-read' } as const;
describe('computer scouting through normal moves', () => {
  it('sends both scouts to distinct places it already knows and leaves human orders alone', () => {
    const game = createSimulationBridge(seed, fast);
    const human = scouts(game, 1);
    const enemy = scouts(game);
    expect([human.length, enemy.length]).toEqual([1, 2]);
    const before = vision(game);
    const positions = enemy.map(u => ({ ...game.world.getComponent<UnitTransformComponent>(u.id, 'unitTransform')! }));
    game.step(100);
    const moves = walks(game, enemy.map(u => u.id));
    expect(moves.map(m => m.unitId).sort()).toEqual(enemy.map(u => u.id).sort());
    expect(moves[0].target).not.toEqual(moves[1].target);
    for (const { target } of moves) expect(before.isExplored(2, target.x, target.y)).toBe(true);
    // A heading step must not tug the scout away from the start of the queued route.
    expect(enemy.map(u => game.world.getComponent(u.id, 'unitTransform'))).toEqual(positions);
    expect(walks(game, human.map(u => u.id))).toEqual([]);
  });

  it('uses a way out of the northeast patrol corner instead of revisiting two cells', () => {
    const game = createSimulationBridge(seed, fast);
    const { id } = scouts(game)[0];
    const { maxX: x, minY: y } = game.world.getComponent<WanderBoundsComponent>(id, 'wanderBounds')!;
    Object.assign(game.world.getComponent<Position>(id, 'position')!, { x, y });
    Object.assign(game.world.getComponent<UnitTransformComponent>(id, 'unitTransform')!, { fineX: x * 4, fineY: y * 4 });
    const visits = new Set<string>();
    for (let t = 0; t < 600; t++) {
      game.step(100);
      const p = game.world.getComponent<Position>(id, 'position')!;
      visits.add(p.x + ',' + p.y);
    }
    expect(visits.size).toBeGreaterThan(15);
  });

  it('reveals fresh ground on both sides after the old opening patrol stopped gaining ground', () => {
    const game = createSimulationBridge('aoe2-prototype', { ...fast, forceAiForOwners: new Set([1]) });
    for (let t = 0; t < 600; t++) game.step(100);
    const midway = [1, 2].map(p => explored(game, p));
    for (let t = 600; t < 1200; t++) game.step(100);
    for (const p of [1, 2]) expect(explored(game, p) - midway[p - 1]).toBeGreaterThan(100);
  });

  it('rebuilds the next legs from a mid-walk save with the same orders and positions', () => {
    const game = createSimulationBridge(seed, fast);
    const ids = scouts(game).map(u => u.id);
    for (let t = 0; t < 20; t++) game.step(100);
    const loaded = createSimulationBridge(seed, { ...fast, savedGame: game.saveGame() });
    function play(b: Bridge) {
      const legs = [];
      for (let t = 0; t < 300; t++) {
        b.step(100);
        const moves = walks(b, ids);
        if (moves.length) legs.push({ t, moves });
      }
      return { legs, cells: ids.map(id => b.world.getComponent<Position>(id, 'position')), known: explored(b, 2) };
    }
    const actual = play(game);
    expect(actual.legs.length).toBeGreaterThan(2);
    expect(play(loaded)).toEqual(actual);
  });

  it('keeps the original patrol in the coverage lab and old recordings', () => {
    const game = createSimulationBridge(seed, { ...fast, disableAiAttacks: true });
    const ids = scouts(game).map(u => u.id);
    const replay = createWorld(seed, new LayeredVisibilityMap(game.world.grid.width, game.world.grid.height),
      asSchema2Blob(game.saveGame()), 'replay');
    game.step(100);
    replay.world.step();
    expect(walks(game, ids)).toEqual([]);
    expect(walks(replay, ids)).toEqual([]);
  });
});
