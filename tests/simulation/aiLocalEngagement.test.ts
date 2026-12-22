import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';

function sighting({
  count = 3,
  distant = 'archer' as 'archer' | 'barracks',
  local = undefined as 'house' | 'pikeman' | undefined,
  vision = 4,
  survivors = true,
  cart = false,
} = {}) {
  const seed = 'before-the-muster';
  const scenario: PrototypeScenario = {
    seed,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 48, y: 12 }, team: 1, disableAi: true },
      {
        owner: 2,
        townCenter: { x: 6, y: 12 },
        team: 2,
        startingAge: 'castle-age',
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 },
      },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 48, 12),
      ownedSpawn('town-center', 2, 6, 12),
      ...(survivors && distant === 'barracks' ? [ownedSpawn('spearman', 1, 57, 30)] : []),
      ...(cart ? [ownedSpawn('trade-cart', 1, 51, 31)] : []),
      ownedSpawn(distant, 1, 40, 12),
      ownedSpawn('scout', 2, 39, 10, { vision: 5 }),
      ...Array.from({ length: count }, (_, i) => ownedSpawn('pikeman', 2, 12, 12 + i, { vision })),
      ...(local ? [ownedSpawn(local, 1, 20, 12), ownedSpawn('trade-cart', 2, 19, 10, { vision: 5 })] : []),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const game = createSimulationBridge(seed, {
    savedGame: createWorld(seed, map, undefined, 'live', { scenario }).saveGame(),
    renderProjection: 'on-read',
  });
  const { units, buildings } = game.getEconomyState();
  const first = units.find((v) => v.x === 12 && v.y === 12)!.id;
  const at = (x: number) => [...units, ...buildings].find((v) => v.x === x && v.y === 12)?.id;
  expect(game.step(100).ticks).toBe(1);
  expect(game.isCellVisibleForOwner(2, 40, 12)).toBe(true);
  if (local) expect(game.isCellVisibleForOwner(2, 20, 12)).toBe(true);
  const sent = game.pendingCommands
    .filter((c) => c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === first)
    .map((c) => (c.data as { targetEntityId: number }).targetEntityId);
  return { sent, close: at(20), far: at(40) };
}

describe('a scout can locate an enemy without committing a small army to a cross-map walk', () => {
  it.each(['archer', 'barracks'] as const)('waits for reinforcements after the scout sees a far %s', (distant) => {
    expect(sighting({ distant }).sent).toEqual([]);
  });
  it.each(['pikeman', 'house'] as const)(
    'answers a nearby %s even with a higher priority distant unit in sight',
    (local) => {
      const { sent, close } = sighting({ local });
      expect(close).toBeDefined();
      expect(sent).toEqual([close]);
    },
  );
  it('answers a nearby building when distant higher-priority buildings are visible', () => {
    const { sent, close } = sighting({ local: 'house', distant: 'barracks' });
    expect(sent).toEqual([close]);
  });
  it('honors the personal field of view and sends a complete group', () => {
    for (const options of [{ vision: 30 }, { count: 7 }]) {
      const { sent, far } = sighting(options);
      expect(sent).toEqual([far]);
    }
  });
  it('allows a small group to finish an enemy with no units', () => {
    const { sent, far } = sighting({ distant: 'barracks', survivors: false });
    expect(sent).toEqual([far]);
  });
  it('does not mistake a surviving cart for a defense, or overlook a surviving spearman', () => {
    const empty = sighting({ distant: 'barracks', survivors: false, cart: true });
    expect(empty.sent).toEqual([empty.far]);
    expect(sighting({ distant: 'barracks', survivors: true, cart: true }).sent).toEqual([]);
  });
});
