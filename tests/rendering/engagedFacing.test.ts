import { VisibilityMap } from 'civ-engine';
import { toEngineWorld } from '../../src/game/simulation/bridge/pureHelpers';
import { createProjector } from '../../src/game/simulation/bridge/visibility';
import { expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { makeReplayBridge } from '../../src/game/simulation/replay/makeReplayBridge';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelEntityPreparer } from '../../src/rendering/voxel/aoeVoxelEntityPrep';

const seed = 'facing-at-rest';
function scene() {
  const scenario: PrototypeScenario = {
    seed,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 8, y: 18 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 36, y: 8 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 8, 18),
      ownedSpawn('town-center', 2, 36, 8),
      ownedSpawn('watch-tower', 2, 24, 14, { vision: 7 }),
      ownedSpawn('battering-ram', 1, 24, 15, { vision: 6 }),
      ownedSpawn('capped-ram', 1, 23, 14, { vision: 6 }),
      ownedSpawn('siege-ram', 1, 25, 14, { vision: 6 }),
      ownedSpawn('militia', 1, 27, 13, { vision: 6 }),
    ],
  };
  const fog = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const initial = createWorld(seed, fog, undefined, 'live', { scenario });
  const game = createSimulationBridge(seed, { savedGame: initial.saveGame(), renderProjection: 'on-read' });
  const { units, buildings } = game.getEconomyState();
  const tower = buildings.find((b) => b.buildingType === 'watch-tower')!;
  for (const u of units) {
    expect(game.selectEntityById(u.id)).toBe(true);
    expect(game.issueContextCommandAtEntity(tower.id)).toBe(true);
  }
  for (let n = 0; n < 3; n++) game.step(100);
  return { game, units, tower };
}

function expectHeading(game: ReturnType<typeof createSimulationBridge>) {
  const t = game.world.tick;
  const scene = createDisplayedPositionSmoother();
  const rig = new AoeVoxelEntityPreparer(true);
  const all = scene.apply([...game.getRenderState().entities], t, 0);
  const units = rig.prepare(all, t * 100).entities.filter((e) => e.entity.layer === 'unit');
  expect(units).toHaveLength(4);
  for (const { entity: e, animationState: pose } of units) {
    if (e.entityType === 'militia') {
      expect(e.contactFacing).toBeUndefined();
      continue;
    }
    expect(e.attackAnimation).toBeUndefined();
    expect(pose?.attackWeight).toBe(0);
    expect(pose?.locomotionWeight).toBe(0);
    const x = 24 - e.x,
      y = 14 - e.y,
      r = Math.hypot(x, y);
    expect(pose?.directionX).toBeCloseTo(x / r);
    expect(pose?.directionZ).toBeCloseTo(y / r);
  }
}

it('recovers the actual directions after a fresh load without fabricating another attack', () => {
  const { game, units } = scene();
  const savedGame = game.saveGame();
  const fresh = createSimulationBridge(seed, { savedGame: structuredClone(savedGame) });
  expectHeading(fresh);
  const id = units.find((u) => u.unitType === 'battering-ram')!.id;
  expect(fresh.selectEntityById(id)).toBe(true);
  expect(fresh.issueMoveCommand(24, 21)).toBe(true);
  fresh.step(100);
  expect(fresh.getRenderState().entities.find((e) => e.id === id)?.contactFacing).toBeUndefined();
});

it('uses the replay perspective and never publishes orders from the other side', () => {
  const { game } = scene();
  const saved = game.saveGame();
  for (const fogOwner of [1, 2]) {
    const world = createReplayWorldOnly(structuredClone(saved.worldSnapshot));
    const replay = makeReplayBridge(world, { fogOwner });
    try {
      if (fogOwner === 1) expectHeading(replay);
      else {
        const rivals = replay.getRenderState().entities.filter((e) => e.owner === 1 && e.layer === 'unit');
        expect(rivals).toHaveLength(4);
        for (const unit of rivals) expect(unit.contactFacing).toBeUndefined();
      }
    } finally {
      replay.disposeReplayRenderAdapter();
    }
  }
});

// Only the north-west corner is lit by our ally. The local source
// does not reveal the target and the opponent is not a source of sight.
it('requires a visible footprint in the viewing side’s actual shared sight', () => {
  const { game, units } = scene();
  const id = units.find((u) => u.unitType === 'capped-ram')!.id;
  const ref = game.world.getEntityRef(id)!;
  const visibility = new VisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  visibility.setSource(1, id, { x: 22, y: 14, radius: 1 });
  visibility.setSource(3, 91, { x: 24, y: 13, radius: 1 });
  visibility.update();
  const allies: number[] = [];
  const projector = createProjector(
    visibility,
    1,
    seed,
    () => false,
    () => null,
    () => [],
    () => [],
    () => undefined,
    () => undefined,
    () => [],
    () => allies,
    undefined,
    () => ({ x: 24, y: 14, width: 3, height: 3 }),
  );
  const read = () => projector.projectEntity(ref, toEngineWorld(game.world), null)?.contactFacing;
  expect(read()).toBeUndefined();
  allies.push(3);
  expect(read()).toHaveLength(2);
  allies.pop();
  expect(read()).toBeUndefined();
});
