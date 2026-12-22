// The moving edge of sight should rebuild a newly visible cell and any adjacent faded details, never the whole field.
// Compare to the complete recipe before counting work, including every diagonal case at a shore.
import { describe, expect, it, vi } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { ProjectedEntityView, ProjectedFrameView } from '../../src/game/simulation/types';
import { shadeAtShroud } from '../../src/rendering/voxel/aoeDeGroundDecor';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { packDeGround } from '../../src/rendering/voxel/aoeDeGroundData';
import { seaChart } from '../../src/rendering/voxel/seaState';
import * as recipes from '../../src/rendering/voxel/aoeVoxelRecipeTypes';
import { aoeVoxelSnapshotDelta } from '../../src/rendering/voxel/aoeVoxelSnapshotDelta';
import { createTerrainDetailParts } from '../../src/rendering/voxel/aoeVoxelTerrain';
import * as decor from '../../src/rendering/voxel/aoeVoxelTerrainDecor';
import { AoeVoxelTerrainFrame } from '../../src/rendering/voxel/aoeVoxelTerrainFrame';
import { createDeTinySizedBridge } from '../helpers/deTinySizedWorld';

function tile(x: number, y: number, water = false): ProjectedEntityView {
  return {
    id: 1 + x + y * 10,
    generation: 1,
    kind: 'tile',
    layer: 'terrain',
    entityType: water ? 'water' : 'grass',
    owner: null,
    x,
    y,
    elevation: 0,
    tint: water ? 0x335574 : 0x88c566,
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
    mapHeight: 3,
    visibleCells,
    exploredCells: [],
    recentUnitDeaths: [],
    projectiles: [],
  };
}

describe('terrain detail at a moving fog edge', () => {
  it('fades grass only beside unseen cells and refreshes them without a sight change', () => {
    const landscape = Array.from({ length: 9 }, (_, n) => tile(n % 3, Math.floor(n / 3)));
    const full = createTerrainDetailParts([landscape[4]!]);
    expect(full.length).toBeGreaterThan(0);
    const current = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
    const exploredCells = [4];
    const dim = current.detailParts(landscape, { ...fog([4]), exploredCells });
    expect(dim.map((part) => part.key)).toEqual(full.map((part) => part.key));
    expect(dim.some((part, n) => part.tint < full[n]!.tint)).toBe(true);
    const changed = landscape.map((cell, n) => (n === 4 ? cell : tile(cell.x, cell.y, true)));
    expect(current.detailParts(changed, { ...fog([4]), exploredCells })).toEqual(dim);
    exploredCells.push(1, 0, 2, 3, 7, 5, 6, 8);
    const restored = current.detailParts(changed, { ...fog([4]), exploredCells });
    expect(restored).toEqual(full);
    expect(current.detailParts(changed, { ...fog([4]), exploredCells })).toBe(restored);
    expect(current.detailParts(landscape, { ...fog([4]), exploredCells: [4] })).toEqual(dim);
    expect(current.detailParts(landscape, null)).toEqual(createTerrainDetailParts(landscape));
  });

  it('keeps every highlight inside the shaded sea as exploration crosses the last visible water cell', () => {
    // Fish Trap crossing at (19, 10). A bright standalone instance here
    // bypassed the shroud. Only the ground shader may draw the surface.
    const cells = [tile(19, 10, true)];
    const frame = { ...fog([619], 60), mapHeight: 32, exploredCells: [558, 618, 619, 678] };
    const current = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
    const all = { ...frame, exploredCells: [558, 559, 560, 618, 619, 620, 678, 679, 680] };
    expect(createTerrainDetailParts(cells)).toEqual([]);
    for (const view of [frame, all, { ...frame, visibleCells: [] }]) {
      expect(current.detailParts(cells, view)).toEqual([]);
    }
    const crossing = [...cells, tile(20, 10)];
    const open = packDeGround(cells, frame, 0.5);
    const hidden = packDeGround(crossing, frame, 0.5);
    const known = packDeGround(crossing, all, 0.5);
    expect(hidden.fields[4 * 619 + 3]).toBe(255);
    expect(hidden.fields[4 * 620 + 1]).toBe(0);
    expect(known.fields[4 * 620 + 1]).toBe(255);
    const depth = (data: typeof hidden) => seaChart(data).data[4 * 619]!;
    expect(depth(hidden)).toBe(depth(open));
    expect(depth(known)).toBeLessThan(depth(hidden));
    expect(depth(packDeGround(crossing, frame, 0.5))).toBe(depth(open));
  });

  it('refreshes the Natural shroud for all eight neighbours without rebuilding for reordered exploration', () => {
    const cells = Array.from({ length: 9 }, (_, n) => tile(n % 3, Math.floor(n / 3)));
    const shared = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
    for (let mask = 0; mask < 256; mask++) {
      const exploredCells = [0, 1, 2, 3, 5, 6, 7, 8].filter((_, bit) => mask & (1 << bit));
      const frame = { ...fog([4]), exploredCells };
      const fresh = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
      const actual = shared.detailParts(cells, frame);
      expect(actual, 'explored mask ' + String(mask)).toEqual(fresh.detailParts(cells, frame));
      const version = shared.detailVersion;
      expect(shared.detailParts(cells, { ...frame, exploredCells: exploredCells.reverse() })).toBe(actual);
      expect(shared.detailVersion).toBe(version);
    }
    const corner = [tile(0, 0)];
    expect(shared.detailParts(corner, { ...fog([0], 1), mapHeight: 1 })).toEqual(createTerrainDetailParts(corner));
  });

  it('sees changes to visible neighbours missing from a sparse terrain list', () => {
    const grass = [tile(1, 1)];
    const current = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
    const frame = { ...fog([4]), exploredCells: [4] };
    const dim = current.detailParts(grass, frame);
    const all = { ...frame, visibleCells: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
    const full = createTerrainDetailParts(grass);
    expect(dim).not.toEqual(full);
    expect(current.detailParts(grass, all)).toEqual(full);
    expect(current.detailParts(grass, frame)).toEqual(dim);
  });

  it('handles sparse and duplicate terrain without sizing a lighting buffer from map dimensions', () => {
    const sparse = [tile(0, 0)];
    const one = createTerrainDetailParts(sparse);
    const current = new AoeVoxelTerrainFrame({ fadeAtShroud: true });
    const width = 200_000_000;
    const frame = { ...fog([0], width), mapHeight: 200, exploredCells: [1, width, width + 1] };
    expect(current.detailParts(sparse, frame)).toEqual(one);
    const irregular = [sparse[0]!, sparse[0]!];
    expect(current.detailParts(irregular, frame)).toEqual(createTerrainDetailParts(irregular));
    expect(current.detailParts(sparse, frame)).toEqual(one);
  });

  it('equals full visible-only generation across all 256 neighbourhoods', () => {
    const cells = Array.from({ length: 9 }, (_, i) => tile(i % 3, Math.floor(i / 3), i % 2 === 0));
    const current = new AoeVoxelTerrainFrame();
    for (let mask = 0; mask < 256; mask += 1) {
      const visible = [4, ...[0, 1, 2, 3, 5, 6, 7, 8].filter((_, i) => mask & (1 << i))];
      const expected = createTerrainDetailParts(cells.filter((_, i) => visible.includes(i)));
      const parts = current.detailParts(cells, fog(visible));
      expect(parts, 'neighbour mask ' + String(mask)).toEqual(expected);
    }
  });

  it('does not merge hidden, duplicated, re-ordered, or re-tinted cells across map changes', () => {
    const current = new AoeVoxelTerrainFrame();
    const cells = [tile(0, 0), tile(1, 0, true), tile(2, 0), tile(0, 1), tile(1, 1), tile(1, 2, true), tile(2, 2)];
    const changed = cells.map((cell) => ({ ...cell, tint: 0x331aaa }));
    changed[3] = tile(0, 1, true);
    const cases: [ProjectedEntityView[], ProjectedFrameView | null][] = [
      [cells, fog([0, 1, 2, 3, 4, 5, 6, 7, 8])],
      [cells, fog([1, 1, 2, 3])],
      [cells, fog([3, 2, 1])],
      [cells, fog([1, 2, 3], 2)],
      [cells, fog([1, 2, 3], 4)],
      [[...cells].reverse(), fog([3, 2, 1])],
      [cells, null],
      [changed, null],
      [changed, fog([3, 1, 4])],
      [changed, fog([])],
      [changed, fog([2, 3, 4, 100])],
      [cells, null],
      [[...cells, cells[0]!], null],
    ];
    for (const [terrain, frame] of cases) {
      const seen = frame
        ? terrain.filter((cell) => frame.visibleCells.includes(cell.x + cell.y * frame.mapWidth))
        : terrain;
      expect(current.detailParts(terrain, frame)).toEqual(createTerrainDetailParts(seen));
    }
    const bad = [tile(0, 0), tile(1.5, 1)];
    expect(() => current.detailParts(bad, fog([0]))).not.toThrow();
    expect(() => current.detailParts(bad, fog([0, 4]))).toThrow(/safe integer/);
    expect(() => current.detailParts([{ ...tile(0, 0), elevation: 99 }], null)).toThrow(/elevation/);
    expect(current.detailParts(cells, null)).toEqual(createTerrainDetailParts(cells));
    const before = current.detailVersion;
    current.reset();
    expect(current.detailVersion).toBeGreaterThan(before);
    expect(current.detailParts(cells, null)).toEqual(createTerrainDetailParts(cells));
  });

  it('keeps the same detail version when the same tiles appear in a different sight-list order', () => {
    const current = new AoeVoxelTerrainFrame();
    const cells = [tile(0, 0), tile(1, 0, true), tile(2, 0)];
    const before = current.detailParts(cells, fog([1, 2, 0]));
    const version = current.detailVersion;
    expect(current.detailParts(cells, fog([2, 1, 0, 1, 99]))).toBe(before);
    expect(current.detailVersion).toBe(version);
  });

  it('checks a reused mutable sight list against the last rendered cells when a new frame arrives', () => {
    const current = new AoeVoxelTerrainFrame();
    const cells = [tile(0, 0), tile(1, 0, true), tile(2, 0)];
    const visible = [1, 2];
    current.detailParts(cells, fog(visible));
    visible[0] = 0;
    expect(current.detailParts(cells, fog(visible))).toEqual(createTerrainDetailParts([cells[0]!, cells[2]!]));
  });

  it('keeps the sorted parts and version when visibility changes only on undecorated land', () => {
    const current = new AoeVoxelTerrainFrame();
    const terrain = Array.from({ length: 24 }, (_, i) => tile(i % 8, Math.floor(i / 8)));
    const blank = terrain.findIndex((cell) => !createTerrainDetailParts([cell]).length);
    expect(blank).toBeGreaterThanOrEqual(0);
    const seen = terrain.map((_, i) => i).filter((i) => i !== blank);
    const before = current.detailParts(terrain, fog(seen, 8));
    const version = current.detailVersion;
    expect(before.length).toBeGreaterThan(1);
    expect(current.detailParts(terrain, fog([blank, ...seen], 8))).toBe(before);
    expect(current.detailParts(terrain, fog(seen, 8))).toBe(before);
    expect(current.detailVersion).toBe(version);
  });

  const sizes = [
    ['standard', () => createSimulationBridge('aoe2-prototype'), 2_160],
    ['120x120', () => createDeTinySizedBridge(), 14_400],
  ] as const;
  for (const [name, open, count] of sizes) {
    it('builds only the revealed land cell, poses only its decor and sends only that difference on ' + name, () => {
      const state = open().getRenderState();
      const frame = state.frame;
      if (!frame) throw new Error('A game frame is required for the fog test.');
      const terrain = state.entities.filter((entity) => entity.layer === 'terrain');
      expect(terrain).toHaveLength(count);
      const grass = terrain.filter((entity) => entity.entityType === 'grass');
      const indices = grass.map(({ x, y }) => x + y * frame.mapWidth);
      const reveal = grass.findIndex((cell) => createTerrainDetailParts([cell]).length >= 2);
      expect(reveal).toBeGreaterThanOrEqual(0);
      const missing = indices[reveal]!;
      const expected = createTerrainDetailParts([grass[reveal]!]).map((part) => part.key);
      const adapter = new AoeVoxelAdapter();
      const draw = (visibleCells: number[]) =>
        adapter.createSnapshot(terrain, 0, {
          frame: { ...frame, visibleCells },
          placementPreview: null,
          selectionPreviewEntityIds: [],
          selectionMarqueeWorldCorners: null,
        });
      const rest = indices.filter((index) => index !== missing).slice(0, 300);
      const before = draw(rest);
      const land = vi.spyOn(decor, 'landDecorParts');
      const matrices = vi.spyOn(recipes, 'matrixForPart');
      try {
        const after = draw([...rest, missing]);
        const added = aoeVoxelSnapshotDelta(before, after)!.operations;
        const hidden = draw(rest);
        const removed = aoeVoxelSnapshotDelta(after, hidden)!.operations;
        expect(land.mock.calls.map(([view]) => view.id)).toEqual([grass[reveal]!.id]);
        expect(matrices.mock.calls.map(([part]) => part.key).sort()).toEqual(expected);
        expect(added).toMatchObject([
          { op: 'patch-batch-instances', removeInstanceKeys: [], upserts: { instanceKeys: expected } },
        ]);
        expect(removed).toMatchObject([
          { op: 'patch-batch-instances', removeInstanceKeys: expected, upserts: { instanceKeys: [] } },
        ]);
      } finally {
        land.mockRestore();
        matrices.mockRestore();
      }
    });
  }
});

it('dims a grass blade on a thin spur more than one the same distance from an open coast', () => {
  const sample = createTerrainDetailParts([tile(1, 1)])[0]!;
  const blade = { ...sample, tint: 0xffffff, centerX: 1.5, centerZ: 1.5 };
  const tint = (mask: number) => shadeAtShroud([blade], 1, 1, mask)[0]!.tint & 255;
  const north = 2,
    east = 16,
    west = 8;
  expect(tint(0)).toBe(255);
  expect(tint(north)).toBeGreaterThan(40);
  const tip = tint(north | west | east);
  expect(tip).toBeLessThan(tint(north) * 0.65);
  const beside = { ...blade, centerX: 1.27 };
  const tipEdge = shadeAtShroud([beside], 1, 1, north | west | east)[0]!.tint & 255;
  expect(tipEdge).toBeGreaterThan(68);
  expect(tipEdge).toBeLessThan(tip);
  expect(tip).toBeGreaterThan(71);
  // Bit 1 means an unknown *neighbour*. The cell under the blade is
  // always known even if sight has surrounded it on every side.
  expect(tint(255)).toBeGreaterThan(39);
  expect(tint(255)).toBeLessThan(tip);
  const edge = { ...blade, centerZ: 1 };
  expect(shadeAtShroud([edge], 1, 1, north)[0]!.tint).toBe(0);
  expect(blade.tint).toBe(0xffffff);
});
