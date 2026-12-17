import { expect, it } from 'vitest';
import { COLLAPSE_TICKS } from '../../src/game/simulation/renderViewTypes';
import type { ProjectedEntityView, ProjectedFrameView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { createTerrainDetailParts } from '../../src/rendering/voxel/aoeVoxelTerrain';

function tile(x: number, y: number): ProjectedEntityView {
  return {
    id: 1 + x + y * 10,
    generation: 1,
    kind: 'tile',
    layer: 'terrain',
    entityType: 'grass',
    owner: null,
    x,
    y,
    elevation: 0,
    tint: 0x88c566,
    size: 1,
    footprintWidth: 1,
    footprintHeight: 1,
    visualVariant: 'default',
    selected: false,
    currentHp: null,
    maxHp: null,
    isMemory: false,
  };
}

function fog(visibleCells: number[], mapWidth = 3): ProjectedFrameView {
  return {
    tick: 0,
    playerId: 1,
    seed: 'cache',
    mapWidth,
    mapHeight: 8,
    visibleCells,
    exploredCells: [],
    recentUnitDeaths: [],
    projectiles: [],
  };
}

const cells = Array.from({ length: 64 }, (_, i) => tile(i % 8, Math.floor(i / 8)));
const hall: ProjectedEntityView = {
  ...tile(2, 2),
  id: 200,
  owner: 1,
  kind: 'building',
  layer: 'building',
  entityType: 'town-center',
  footprintWidth: 4,
  footprintHeight: 4,
};
const all = cells.map((_, i) => i);
const daylight = fog(all, 8);
function outside({ x, y }: ProjectedEntityView, plot: ProjectedEntityView) {
  return x < plot.x || x >= plot.x + plot.footprintWidth || y < plot.y || y >= plot.y + plot.footprintHeight;
}
function expected(visible: readonly ProjectedEntityView[]) {
  return createTerrainDetailParts(visible)
    .map((p) => p.key)
    .sort();
}
function field(models = true) {
  const adapter = new AoeVoxelAdapter({ models });
  return (plots: ProjectedEntityView[], frame: ProjectedFrameView | null = daylight, land = cells) => {
    const snap = adapter.createSnapshot([...land, ...plots], 0, {
      frame,
      placementPreview: null,
      selectionPreviewEntityIds: [],
      selectionMarqueeWorldCorners: null,
    });
    if (models)
      expect(adapter.modelFrame()?.visibleTerrain).toHaveLength(
        frame ? land.filter((c) => frame.visibleCells.includes(c.y * frame.mapWidth + c.x)).length : land.length,
      );
    return snap.batches
      .flatMap((b) => b.instanceKeys)
      .filter((k) => k.startsWith('terrain:'))
      .sort();
  };
}
it('clears only occupied cells and restores the original tufts when a plot is vacated', () => {
  const draw = field(),
    empty = expected(cells);
  const yard = expected(cells.filter((c) => outside(c, hall)));
  expect(empty.filter((key) => !yard.includes(key))).toContainEqual(expect.stringContaining('grass-tuft'));
  expect(draw([])).toEqual(empty);
  expect(draw([{ ...hall, visualVariant: 'construction' }])).toEqual(yard);
  expect(draw([hall])).toEqual(yard);
  expect(draw([{ ...hall, selected: true }])).toEqual(yard);
  expect(draw([])).toEqual(empty);
});

it('keeps meadow details out of falling masonry until it settles, including across a seek', () => {
  const draw = field();
  const yard = expected(cells.filter(c => outside(c, hall)));
  const open = expected(cells);
  const tick = 37;
  const view = (age: number): ProjectedFrameView => ({
    ...daylight, tick: tick + age, recentBuildingLosses: [{ tick, building: hall }],
  });
  expect(draw([hall])).toEqual(yard);
  expect(draw([], view(-1))).toEqual(open);
  expect(draw([], view(0))).toEqual(yard);
  expect(draw([], view(COLLAPSE_TICKS - 1))).toEqual(yard);
  expect(draw([], view(COLLAPSE_TICKS))).toEqual(open);
  expect(draw([], view(4))).toEqual(yard);
  expect(draw([])).toEqual(open);
});

it('follows overlapping, moved and remembered buildings through changes of sight', () => {
  const draw = field(),
    home: ProjectedEntityView = {
      ...hall,
      id: 201,
      x: 5,
      y: 4,
      entityType: 'house',
      footprintWidth: 2,
      footprintHeight: 2,
    };
  const next = { ...home, x: 1, y: 0 };
  const seen = all.filter((i) => i % 8 >= 2);
  const frame = { ...daylight, visibleCells: seen, exploredCells: all };
  const known = cells.filter((c) => c.x >= 2);
  expect(draw([hall, home])).toEqual(expected(cells.filter((c) => outside(c, hall) && outside(c, home))));
  expect(draw([{ ...hall, isMemory: true }, home], frame)).toEqual(
    expected(known.filter((c) => outside(c, hall) && outside(c, home))),
  );
  expect(draw([home], frame)).toEqual(expected(known.filter((c) => outside(c, home))));
  expect(draw([next], frame)).toEqual(expected(known.filter((c) => outside(c, next))));
  expect(draw([next])).toEqual(expected(cells.filter((c) => outside(c, next))));
});

it('keeps legacy snapshots intact and respects foundations without a fog frame', () => {
  expect(field(false)([hall])).toEqual(expected(cells));
  const draw = field();
  expect(draw([hall], null)).toEqual(expected(cells.filter((c) => outside(c, hall))));
  expect(draw([], null)).toEqual(expected(cells));
});

it('does not use map area to size occupied terrain at a sparse map edge', () => {
  const sparse = cells.filter((c) => c.x < 4 && c.y < 6);
  const edge = 9000000;
  const frame = { ...daylight, mapWidth: edge, mapHeight: edge, visibleCells: sparse.map((c) => c.y * edge + c.x) };
  expect(field()([hall], frame, sparse)).toEqual(expected(sparse.filter((c) => outside(c, hall))));
});

it('uses the latest bounds even when a caller edits the same projected building', () => {
  const draw = field(),
    plot = { ...hall };
  expect(draw([plot])).toEqual(expected(cells.filter((c) => outside(c, hall))));
  plot.x = 4;
  plot.y = 3;
  expect(draw([plot])).toEqual(expected(cells.filter((c) => outside(c, plot))));
  const large = { ...hall, x: 4, y: 3, footprintWidth: 10, footprintHeight: 11 };
  expect(draw([large])).toEqual(expected(cells.filter((c) => outside(c, large))));
});
