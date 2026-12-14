import { describe, expect, it } from 'vitest';

import { getBuildingFootprint } from '../../src/game/content/buildingFootprints';
import { DROP_OFF_ANCHOR_RADIUS } from '../../src/game/simulation/bridge/systems/dropOffAnchor';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createPrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { standardMapSize } from '../../src/game/simulation/mapGeneration/constants';
import { PLAYABLE_MAPS } from '../../src/game/simulation/mapGeneration/playableMaps';
import { createPlayerStarts } from '../../src/game/simulation/mapGeneration/applyStandardPlayerOpening';
import { passabilityGrid, stepsBetween, walkToSite } from './builderWalkProbe';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

const counts = [3, 4, 5, 6, 7, 8];

type MapOpening = ReturnType<typeof createPrototypeScenario>;
type Bridge = ReturnType<typeof createSimulationBridge>;

function checkScript(map: MapOpening): void {
  const { seed, width, height, spawns, terrain } = map;
  const cells = terrain.flat();
  const water = cells.filter((cell) => cell.kind === 'water');
  const fish = spawns.filter((s) => s.kind === 'fish');
  switch (seed) {
    case 'black-forest':
      expect(cells.filter((c) => c.kind === 'forest').length).toBeGreaterThan(cells.length / 2);
      break;
    case 'coastal':
      expect(water).toHaveLength(width * 6);
      expect(water.every((cell) => cell.y >= height - 6)).toBe(true);
      expect(fish.length).toBeGreaterThan(0);
      break;
    case 'islands': {
      expect(cells.every(({ x, kind }) => x < width / 2 - 5 || x >= width / 2 + 5 || kind === 'water')).toBe(true);
      expect(fish.some((s) => Math.abs(s.x - width / 2) <= 5)).toBe(true);
      // On the eight-seat map all players ran out of timber before
      // mustering. Each shore needs reserve wood in proportion to its
      // seats, including the extra western seat in an odd match.
      const reserve = spawns.filter((s) => s.kind === 'tree' && s.baseOwner === null);
      const west = reserve.filter((s) => s.x < width / 2);
      const east = reserve.filter((s) => s.x >= width / 2);
      const count = map.starts.length;
      const opening = spawns.filter((s) => s.kind === 'tree' && s.baseOwner === 1);
      expect(west.length / Math.ceil(count / 2)).toBeGreaterThan(opening.length);
      expect(west.length / Math.ceil(count / 2)).toBe(east.length / Math.floor(count / 2));
      expect(reserve.every((s) => terrain[s.y]![s.x]!.kind === 'forest' && (s.amount ?? 0) > 0
        && s.x > 2 && s.x < width - 3 && s.y > 2 && s.y < height - 3
        && (s.x < width / 2 - 6 || s.x > width / 2 + 5))).toBe(true);
      if (count % 2 === 0) {
        const mirrored = new Set(east.map((s) => s.y * width + width - 1 - s.x));
        expect(west.every((s) => mirrored.has(s.y * width + s.x))).toBe(true);
      }
      break;
    }
    case 'gold-rush': {
      const field = spawns.filter((s) => s.kind === 'gold-mine' && s.baseOwner === null);
      expect(field).toHaveLength(9);
      expect(field.every((s) => s.amount === 1600 && terrain[s.y]![s.x]!.kind === 'grass'
        && Math.hypot(s.x - width / 2, s.y - height / 2) <= 3)).toBe(true);
      break;
    }
    case 'nomad':
      expect(map.nomadStart).toBe(true);
      expect(spawns.some((s) => s.kind === 'sheep' || s.kind === 'scout')).toBe(false);
      break;
    case 'aoe2-prototype':
    case 'arabia':
      expect(water.length).toBeGreaterThan(0);
      expect(cells.some((cell) => cell.kind === 'hill')).toBe(true);
      expect(spawns.filter((s) => s.kind === 'relic')).toHaveLength(2);
      break;
  }
}

function checkEnclosure(map: MapOpening, start: MapOpening['starts'][number]): void {
  const { townCenter, owner } = start;
  const walls = map.spawns.filter((s) => s.kind === 'stone-wall' && s.owner === owner);
  if (map.seed === 'fortress') {
    const distance = (p: { x: number; y: number }) => Math.max(
      Math.abs(p.x - townCenter.x), Math.abs(p.y - townCenter.y),
    );
    expect(walls.length).toBeGreaterThan(30);
    expect(walls.every((wall) => distance(wall) === 11)).toBe(true);
    expect(map.spawns.some((s) => s.kind === 'stone-wall' && s.owner !== owner && distance(s) < 11)).toBe(false);
    expect(map.spawns.filter((s) => s.owner === owner && s.kind === 'castle')).toHaveLength(1);
    expect(map.spawns.filter((s) => s.kind === 'tree' && distance(s) < 11).length).toBeGreaterThanOrEqual(12);
  } else if (map.seed === 'arena') {
    // The mirrored ring is centered on the outer corner of the Town Center.
    const x = townCenter.x + (townCenter.x < map.width / 2 ? 0 : 3);
    const y = townCenter.y + (townCenter.y < map.height / 2 ? 0 : 3);
    const radius = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    expect(walls.length).toBeGreaterThan(10);
    expect(walls.every((wall) => radius(wall) >= 6 && radius(wall) <= 7)).toBe(true);
    expect(map.spawns.filter((s) => s.kind === 'tree' && radius(s) < 6).length).toBeGreaterThanOrEqual(12);
  }
}

function checkAiOpening(bridge: Bridge, map: MapOpening): void {
  const before = bridge.getEconomyState();
  const initial = new Set(before.buildings.map((b) => b.id));
  // Give the AI one standard decision interval plus dispatch time. End
  // the probe once every computer player has placed a new building.
  stepBridgeUntil(bridge, () => {
    const orders = new Set(bridge.getEconomyState().buildings
      .filter((b) => !initial.has(b.id))
      .map((b) => b.owner));
    return map.starts.slice(1).every(({ owner }) => orders.has(owner));
  }, { maxSteps: 35 });
  const after = bridge.getEconomyState();
  expect(bridge.getMatchState().outcome).toBe('running');
  for (const { owner } of map.starts.slice(1)) {
    const seat = map.seed + ' AI ' + owner;
    expect(after.playerResources[owner], seat).not.toEqual(before.playerResources[owner]);
    expect(after.buildings.some((b) => b.owner === owner && !initial.has(b.id)), seat).toBe(true);
    expect(after.units.some((u) => u.owner === owner && u.unitType === 'villager' && u.task !== 'idle'), seat)
      .toBe(true);
  }
}

describe('the setup roster seats the requested players', () => {
  it.each(PLAYABLE_MAPS)('recovers a playable $seed duel on an invalid direct count', ({ seed }) => {
    const game = createPrototypeScenario(seed, Number.NaN);
    expect(game.starts.map(s => s.owner)).toEqual([1, 2]);
    expect(game).toEqual(createPrototypeScenario(seed, 2));
  });

  for (const { seed } of PLAYABLE_MAPS) {
    it.each(counts)(seed + ' opens with %i seats', (playerCount) => {
      const map = createPrototypeScenario(seed, playerCount);
      expect(map.starts).toHaveLength(playerCount);
      expect(map).toMatchObject({ seed, ...standardMapSize(playerCount) });
      expect(map.starts.map(({ owner, civilization }) => ({ owner, civilization }))).toEqual(
        createPlayerStarts(playerCount).map(({ owner, civilization }) => ({ owner, civilization })),
      );

      // The setup screen's Two sides choice puts the odd seat on side one.
      // A four-player match used to boot only the two allies.
      const teamsByOwner = new Map(map.starts.map(({ owner }) => [
        owner, owner <= Math.ceil(playerCount / 2) ? 1 : 2,
      ]));
      const bridge = createSimulationBridge(seed, { playerCount, teamsByOwner, renderProjection: 'on-read' });
      expect(bridge.getMapSize()).toEqual(standardMapSize(playerCount));
      const { units, buildings } = bridge.getEconomyState();
      const west = units.find((u) => u.owner === 1 && u.unitType === 'villager')!;
      const east = units.find((u) => u.owner === playerCount && u.unitType === 'villager')!;
      checkScript(map);
      const trees = map.spawns.filter((s) => s.kind === 'tree');
      for (const start of map.starts) {
        const { owner, townCenter } = start;
        const mine = units.filter((unit) => unit.owner === owner);
        for (const other of map.starts.filter((p) => p.owner > owner)) {
          expect(Math.hypot(townCenter.x - other.townCenter.x, townCenter.y - other.townCenter.y)).toBeGreaterThan(20);
        }
        expect(map.spawns.filter((s) => s.kind === 'villager' && s.owner === owner)).toHaveLength(3);
        checkEnclosure(map, start);
        const villagers = mine.filter((u) => u.unitType === 'villager');
        const home = villagers[0]!;
        const seat = seed + ' / player ' + owner;
        expect(villagers.length, seat).toBeGreaterThanOrEqual(3);
        expect(new Set(mine.map((u) => u.y * map.width + u.x)).size, seat).toBe(mine.length);
        const grid = passabilityGrid(bridge, home.id);
        const canWalkTo = (point: { x: number; y: number }) => Number.isFinite(stepsBetween(grid, home, point));
        expect(mine.every(canWalkTo), seat + ' starts together on open ground').toBe(true);
        if (seed === 'islands') {
          expect(canWalkTo(west), seat + ' on the west island').toBe(teamsByOwner.get(owner) === 1);
          expect(canWalkTo(east), seat + ' on the east island').toBe(teamsByOwner.get(owner) === 2);
        } else {
          expect(canWalkTo(west), seat + ' has a route to other homes').toBe(true);
        }

        const homes = buildings.filter((b) => b.owner === owner && b.buildingType === 'town-center');
        expect(homes).toHaveLength(seed === 'nomad' ? 0 : 1);
        if (seed !== 'nomad') {
          expect(map.spawns.filter((s) => s.baseOwner === owner && s.kind === 'sheep')).toHaveLength(4);
          expect(mine.filter((u) => u.unitType === 'scout')).toHaveLength(1);
          expect(homes[0]).toMatchObject(townCenter);
          expect(walkToSite(grid, home, { ...townCenter, ...getBuildingFootprint('town-center') }), seat)
            .toBeLessThan(Infinity);
        }
        const canGather = (resource: { x: number; y: number }) => Number.isFinite(
          walkToSite(grid, home, { ...resource, width: 1, height: 1 }),
        );
        for (const kind of ['berry-bush', 'boar', 'gold-mine', 'stone-mine']) {
          const patch = map.spawns.filter((s) => s.baseOwner === owner && s.kind === kind);
          expect(patch.some(canGather), seat + ' reaches ' + kind).toBe(true);
        }
        const inRange = trees.filter((tree) => (
          Math.abs(tree.x - townCenter.x) + Math.abs(tree.y - townCenter.y) <= DROP_OFF_ANCHOR_RADIUS
        ));
        expect(inRange.some(canGather), seat + ' reaches a woodline in camp range').toBe(true);
        if (seed === 'islands') {
          expect(inRange.some((tree) => tree.baseOwner === null && canGather(tree)),
            seat + ' can harvest a reserve grove in camp range').toBe(true);
          const shore = teamsByOwner.get(owner) === 1 ? map.width / 2 - 5 : map.width / 2 + 4;
          const channel = { x: shore, y: 2, width: 1, height: map.height - 4 };
          expect(walkToSite(grid, home, channel), seat + ' can reach the channel').toBeLessThan(Infinity);
        }
      }
      checkAiOpening(bridge, map);
    }, 30_000);
  }

  it.each(['arena-fixture', 'black-forest-fixture', 'ai-ferry-fixture', 'naval-fixture'])('keeps %s fixed', (seed) => {
    expect(createPrototypeScenario(seed, 8)).toEqual(createPrototypeScenario(seed));
  });
});
