import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createSpawnFinders } from '../../src/game/simulation/bridge/bridgeHelpers';
import { canGarrisonAt } from '../../src/game/simulation/prototypeBuildingRules';
import type { BuildingType } from '../../src/game/simulation/types';

const seed = 'building-card-keys-fixture';
const opts = { renderProjection: 'on-read' } as const;
type Game = ReturnType<typeof createSimulationBridge>;

function select(game: Game, type: BuildingType) {
  const site = game.getEconomyState().buildings.find(b => b.owner === 1 && b.buildingType === type)!;
  expect(game.selectEntityById(site.id)).toBe(true);
  return site;
}

function run(game: Game, ticks: number) {
  for (let n = 0; n < ticks; ++n) game.step(100);
}

function train(game: Game) {
  const unit = game.getSelectionState().trainOptions[0]!;
  expect(game.queueTrainUnit(unit)).toBe(true);
  game.step(100);
  run(game, game.getSelectionState().queue[0]!.remainingTicks);
  return unit;
}

describe('a gather point on the production building itself', () => {
  it.each([
    'town-center', 'barracks', 'stable', 'archery-range', 'siege-workshop',
    'market', 'monastery', 'castle', 'dock',
  ] as const)('trains inside the %s and releases on the correct terrain', type => {
    const game = createSimulationBridge(seed, opts);
    const site = select(game, type);
    expect(game.issueContextCommandAtEntity(site.id)).toBe(true);
    const unitType = train(game);
    expect(game.getSelectionState().rallyPoint).toMatchObject({ inside: true });
    expect(game.getSelectionState().inventory).toMatch(/^1 \/ /);
    expect(game.getSelectionState().queue).toHaveLength(0);
    expect(game.getSelectionState().actionOptions).toContain('ungarrison');
    expect(game.getEconomyState().population[1]!.current).toBe(1);
    expect(game.getEconomyState().units.filter(u => u.owner === 1)).toHaveLength(0);
    expect(game.issueAction('ungarrison')).toBe(true);
    run(game, 2);
    const outside = game.getEconomyState().units.filter(u => u.owner === 1);
    expect(outside).toHaveLength(1);
    expect(outside[0]).toMatchObject({ unitType, task: 'idle' });
    expect(game.getSelectionState().actionOptions).not.toContain('ungarrison');
    if (type === 'dock') expect(outside[0]).toMatchObject({ x: 8, y: 24 });
    expect(game.getEconomyState().population[1]!.current).toBe(1);
  });

  it('accepts the interior of the footprint and sends a saved recruit to the new flag on release', () => {
    const game = createSimulationBridge('aoe2-prototype', opts);
    const town = select(game, 'town-center');
    const bush = game.getEconomyState().resources.find(r => r.x === 5 && r.y === 10)!;
    expect(game.issueContextCommand(town.x + 1, town.y + 1)).toBe(true);
    expect(game.getSelectionState().rallyPoint).toMatchObject({ inside: true });
    expect(game.getSelectionState().attack).toBeNull();
    train(game);
    expect(game.getSelectionState().attack).toBe(5);
    const next = createSimulationBridge('aoe2-prototype', { ...opts, savedGame: game.saveGame() });
    select(next, 'town-center');
    expect(next.getSelectionState().attack).toBe(5);
    expect(next.issueContextCommandAtEntity(bush.id)).toBe(true);
    expect(next.issueAction('ungarrison')).toBe(true);
    const recruit = next.getEconomyState().population[1]!.current;
    run(next, 1);
    expect(next.getEconomyState().units.filter(u => u.owner === 1)).toHaveLength(recruit);
    // A release may be on the far side. Wait for the first pickup.
    for (let t = 0; t < 380 && next.getEconomyState().resources.find(r => r.id === bush.id)!.amount === bush.amount; t++) {
      next.step(100);
    }
    expect(next.getSelectionState().attack).toBeNull();
    expect(next.getEconomyState().resources.find(r => r.id === bush.id)!.amount).toBeLessThan(bush.amount);
  });

  it('does not require an outdoor opening to train indoors, and never loses a trapped recruit', () => {
    const game = createSimulationBridge('blocked-stable-spawn-fixture', opts);
    const site = select(game, 'stable');
    expect(game.issueContextCommandAtEntity(site.id)).toBe(true);
    train(game);
    expect(game.getSelectionState().inventory).toBe('1 / 10 garrisoned');
    game.issueAction('ungarrison');
    run(game, 2);
    expect(game.getSelectionState().inventory).toBe('1 / 10 garrisoned');
    expect(game.getEconomyState().population[1]!.current).toBe(1);
  });

  it.each(['release', 'move the flag'])('keeps the eleventh unit paid and ready until we %s', action => {
    const game = createSimulationBridge(seed, opts);
    const site = select(game, 'stable');
    game.issueContextCommandAtEntity(site.id);
    for (let i = 0; i < 10; ++i) train(game);
    expect(game.getSelectionState().inventory).toBe('10 / 10 garrisoned');
    train(game);
    expect(game.getSelectionState().queue[0]).toMatchObject({ isBlocked: true, remainingTicks: 0 });
    expect(game.getSelectionState().activity).toEqual({ verb: 'garrison full', target: null });
    const paid = game.getHudState().playerResources;
    const saved = createSimulationBridge(seed, { ...opts, savedGame: game.saveGame() });
    select(saved, 'stable');
    if (action === 'release') expect(saved.issueAction('ungarrison')).toBe(true);
    else expect(saved.issueContextCommand(site.x, site.y + 4)).toBe(true);
    run(saved, 4);
    const outside = saved.getEconomyState().units.filter(u => u.owner === 1);
    expect(saved.getSelectionState().queue).toHaveLength(0);
    expect(saved.getHudState().playerResources).toEqual(paid);
    expect(saved.getEconomyState().population[1]!.current).toBe(11);
    expect(saved.getSelectionState().inventory).toBe(action === 'release' ? '1 / 10 garrisoned' : '10 / 10 garrisoned');
    expect(outside).toHaveLength(action === 'release' ? 10 : 1);
  }, 30000);

  it('keeps an unrelated placement active when a recruit is born indoors', () => {
    const game = createSimulationBridge('aoe2-prototype', opts);
    const town = select(game, 'town-center');
    game.issueContextCommandAtEntity(town.id);
    expect(game.queueTrainUnit('villager')).toBe(true);
    game.step(100);
    const ticks = game.getSelectionState().queue[0]!.remainingTicks;
    run(game, ticks - 1);
    const builder = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
    game.selectEntityById(builder.id);
    expect(game.beginBuildingPlacement('house')).toBe(true);
    run(game, 2);
    expect(game.getSelectionState().selectedEntityId).toBe(builder.id);
    expect(game.getSelectionState().placementMode).toBeTruthy();
    game.clearSelection();
    select(game, 'town-center');
    expect(game.getSelectionState().inventory).toContain('1 / ');
  });

  it.each(['train', 'release'])('uses the safe exit facing an outside flag on %s', action => {
    const game = createSimulationBridge(seed, opts);
    const site = select(game, 'stable');
    if (action === 'release') {
      game.issueContextCommandAtEntity(site.id);
      train(game);
      expect(game.getEconomyState().population[1]!.current).toBe(1);
    }
    expect(game.issueContextCommand(site.x + 1, site.y + 6)).toBe(true);
    if (action === 'train') train(game);
    else {
      expect(game.issueAction('ungarrison')).toBe(true);
      game.step(100);
    }
    expect(game.getEconomyState().units.filter(u => u.owner === 1)).toMatchObject([
      { x: site.x + 1, y: site.y + 3 },
    ]);
  });

  it('launches at a corner when the only broadside water is a dead end', () => {
    const finder = createSpawnFinders({
      getApproachCellsForFootprint: () => [{ x: 5, y: 3 }],
      getNearestMoveCandidates: p => [p],
      buildingFootprint: () => ({ width: 3, height: 3 }),
      shipAt: () => false,
      uniquePositions: cells => cells,
      isCellPassableForSpawn: () => false,
      isCellPassableForSpawnInDomain: (x, y) => (x === 5 && y === 3) || (x >= 7 && y >= 7),
    });
    expect(finder.findBuildingSpawnPosition({ x: 4, y: 4 }, 'dock', { domain: 'water' })).toEqual({ x: 7, y: 7 });
  });

  it.each(['individual', 'group'] as const)('gives ships separate berths at a corner Dock and after %s orders', order => {
    const game = createSimulationBridge(seed, opts);
    const dock = select(game, 'dock');
    game.issueContextCommandAtEntity(dock.id);
    for (let i = 0; i < 5; ++i) train(game);
    expect(game.issueAction('ungarrison')).toBe(true);
    run(game, 2);
    function atSea(g: Game) {
      return g.getRenderState().entities.filter(e => e.entityType === 'fishing-ship')
        .map(e => [e.id, e.x, e.y] as const).sort(([a], [b]) => a - b);
    }
    const boats = atSea(game);
    expect(boats).toHaveLength(5);
    // Five hulls do not fit on the only tile at the corner. Other berths
    // must be in the same bay, within two water steps of that corner.
    const cells = (units: typeof boats) => new Set(units.map(([, x, y]) => Math.floor(x) + ',' + Math.floor(y)));
    expect(boats.every(([, x, y]) => x >= 8 && y < 25 && Math.floor(x) - 8 + 24 - Math.floor(y) <= 2)).toBe(true);
    expect(cells(boats).has('8,24')).toBe(true);
    expect(cells(boats).size).toBe(boats.length);
    const saved = createSimulationBridge(seed, { ...opts, savedGame: game.saveGame() });
    expect(atSea(saved)).toEqual(boats);
    const move = (g: Game) => {
      if (order === 'group') {
        expect(g.selectUnitsByIds(boats.map(([id]) => id))).toBe(true);
        expect(g.issueMoveCommand(13, 23)).toBe(true);
      } else for (const [id] of boats) {
        g.selectEntityById(id);
        g.issueContextCommand(13, 23);
      }
      run(g, 240);
      return atSea(g);
    };
    const arrived = move(game);
    if (order === 'group') {
      // The default line runs across the direction of travel. All five
      // formation slots are in this same bay.
      expect([...cells(arrived)].sort()).toEqual(['12,21', '13,21', '13,22', '13,23', '13,24']);
    } else {
      expect(arrived.every(([, x, y]) => y >= 21 && y < 25 &&
        Math.abs(Math.floor(x) - 13) + Math.abs(Math.floor(y) - 23) <= 2)).toBe(true);
    }
    expect(cells(arrived).has('13,23')).toBe(true);
    expect(cells(arrived).size).toBe(boats.length);
    run(game, 240);
    expect(atSea(game)).toEqual(arrived);
    expect(move(saved)).toEqual(arrived);
  });

  it('does not turn production space into a shelter for units outside', () => {
    for (const type of ['barracks', 'stable', 'archery-range', 'siege-workshop', 'market', 'monastery'] as const) {
      expect(canGarrisonAt(type, 'villager')).toBe(false);
      expect(canGarrisonAt(type, 'archer')).toBe(false);
    }
  });
});
