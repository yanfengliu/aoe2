import { it, expect } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { buildingHealthStatesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { makeReplayBridge } from '../../src/game/simulation/replay/makeReplayBridge';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { createBuildingParts } from '../../src/rendering/voxel/aoeVoxelBuildingRecipes';

const seed = 'multi-villager-construction-fixture';
function build() {
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const crew = game
    .getEconomyState()
    .units.filter((u) => u.owner === 1 && u.unitType === 'villager')
    .slice(2, 5);
  expect(game.selectUnitsByIds(crew.map((u) => u.id))).toBe(true);
  expect(game.beginBuildingPlacement('house')).toBe(true);
  expect(game.confirmBuildingPlacement(10, 15)).toBe(true);
  game.step(100);
  const site = () => game.getEconomyState().buildings.find((b) => b.buildingType === 'house')!;
  const id = site().id;
  const read = (bridge: typeof game) => bridge.getRenderState().entities.find((e) => e.id === id)!;
  return { game, read, site, id };
}

it('counts the crew’s actual work from the foundation to completion, including fractional builder ticks', () => {
  const { game, read, site } = build();
  const stages = new Set<string>();
  let sampled = 0;
  for (let n = 0; n < 300; n++) {
    const real = site(),
      shown = read(game);
    if (real.isComplete) {
      expect(shown.visualVariant).toBe('complete');
      expect(shown).not.toHaveProperty('buildProgress');
      expect(sampled).toBeGreaterThan(50);
      expect(stages).toEqual(new Set(['footings', 'framing', 'hoist']));
      return;
    }
    if (real.buildProgressTicks > 0) {
      sampled++;
      const fraction = real.buildProgressTicks / real.totalBuildTicks;
      expect(shown.buildProgress).toBeCloseTo(fraction, 9);
      const stage = modelFor(shown)!;
      expect(stage).toBe(fraction < 1 / 3 ? 'footings' : fraction < 2 / 3 ? 'framing' : 'hoist');
      stages.add(stage);
    }
    game.step(100);
  }
  throw Error('No completed house');
});

it('a hit can lower health without undoing the walls in play, after a load or on a replay seek', () => {
  const { game, read, site, id } = build();
  for (let n = 0; n < 138; n++) game.step(100);
  const progress = site().buildProgressTicks / site().totalBuildTicks;
  expect(progress).toBeGreaterThan(0.7);
  expect(progress).toBeLessThan(0.8);
  const intact = read(game),
    saved = game.saveGame();
  if (!('state' in saved.worldSnapshot)) throw new Error('Missing game state');
  const state = saved.worldSnapshot.state;
  const codec = buildingHealthStatesCodec;
  const hp = codec.deserialize(state[codec.slot] as ReturnType<typeof codec.serialize>);
  hp.get(id)!.currentHp = 121;
  state[codec.slot] = codec.serialize(hp);
  const damaged = createSimulationBridge(seed, { savedGame: structuredClone(saved) });
  const replay = makeReplayBridge(createReplayWorldOnly(structuredClone(saved.worldSnapshot)), { fogOwner: 1 });
  try {
    for (const other of [damaged, replay]) {
      const shown = read(other);
      expect(shown.currentHp).toBe(121);
      expect(shown.buildProgress).toBeCloseTo(progress);
      expect(modelFor(shown)).toBe(modelFor(intact));
      expect(createBuildingParts(shown, 'site', 0)).toEqual(createBuildingParts(intact, 'site', 0));
      expect(modelFor({ ...shown, isMemory: true, currentHp: null, maxHp: null })).toBe('framing');
      for (const e of other.getRenderState().entities) if (e.id !== id) expect(e).not.toHaveProperty('buildProgress');
    }
  } finally {
    replay.disposeReplayRenderAdapter();
  }
  for (let i = 0; i < 96; i++) damaged.step(100);
  const finished = read(damaged);
  expect(finished.visualVariant).not.toBe('construction');
  expect(finished.currentHp).toBeLessThan(finished.maxHp!);
  expect(finished).not.toHaveProperty('buildProgress');
});
