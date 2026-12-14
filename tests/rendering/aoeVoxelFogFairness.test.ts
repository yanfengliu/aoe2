// A tiny brightness difference in black fog, or a colour blended across a
// hidden edge, reveals the map. Vary every unknown tile one at a time.
// Compare both texture channels and the submitted world, including detail.
// The unexplored-ground browser test also reads back the rendered pixels.
import { describe, expect, it } from 'vitest';

import { TERRAIN_TINTS } from '../../src/game/simulation/terrainTints';
import type { ProjectedEntityView, TerrainKind } from '../../src/game/simulation/types';
import { packDeGround } from '../../src/rendering/voxel/aoeDeGroundData';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import type { AoeVoxelOverlayInput } from '../../src/rendering/voxel/aoeVoxelOverlayParts';

const SIZE = 8;
const KINDS: readonly TerrainKind[] = ['grass', 'forest', 'water', 'hill'];

// A patchy map, so unexplored cells of every kind border known cells of every
// other kind (the rim blend only fires across a change of kind).
function kindAt(x: number, y: number): TerrainKind {
  return KINDS[(Math.floor(x / 2) + Math.floor(y / 3) * 3 + ((x * y) % 3)) % KINDS.length]!;
}

function tile(x: number, y: number, kind: TerrainKind): ProjectedEntityView {
  return {
    id: 1 + y * SIZE + x,
    generation: 0,
    kind: 'tile',
    layer: 'terrain',
    entityType: kind,
    owner: null,
    x,
    y,
    elevation: 0,
    tint: TERRAIN_TINTS[kind],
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

function map(override?: { x: number; y: number; kind: TerrainKind }): ProjectedEntityView[] {
  const tiles: ProjectedEntityView[] = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const kind = override && override.x === x && override.y === y ? override.kind : kindAt(x, y);
      tiles.push(tile(x, y, kind));
    }
  }
  return tiles;
}

// Visible: the 3x3 block at (2..4, 2..4). Explored: the 5x5 block around it,
// so the explored ring has a rim on all four sides. Unexplored: the rest.
const cellIndex = (x: number, y: number) => y * SIZE + x;
const VISIBLE = new Set<number>();
const EXPLORED = new Set<number>();
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    if (x >= 2 && x <= 4 && y >= 2 && y <= 4) VISIBLE.add(cellIndex(x, y));
    if (x >= 1 && x <= 5 && y >= 1 && y <= 5) EXPLORED.add(cellIndex(x, y));
  }
}
const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
const UNEXPLORED: { x: number; y: number }[] = [];
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    if (!EXPLORED.has(cellIndex(x, y))) UNEXPLORED.push({ x, y });
  }
}

const OVERLAYS: AoeVoxelOverlayInput = {
  frame: {
    tick: 1,
    playerId: 1,
    seed: 'fog-fairness',
    mapWidth: SIZE,
    mapHeight: SIZE,
    visibleCells: [...VISIBLE],
    exploredCells: [...EXPLORED],
    recentUnitDeaths: [],
    projectiles: [],
  },
  placementPreview: null,
  selectionPreviewEntityIds: [],
};

// A second frame where VISIBLE ground touches unexplored ground, as it does at
// the edge of first sight: every cell of the 5x5 block is visible and there is
// no explored ring between it and the dark. Detail parts (grass tufts and
// pebbles) are built only for visible cells, so this is the frame in which a
// detail part that read an unexplored neighbour would show.
const EDGE_OVERLAYS: AoeVoxelOverlayInput = {
  ...OVERLAYS,
  frame: { ...OVERLAYS.frame!, visibleCells: [...EXPLORED] },
};

function snapshotFor(entities: readonly ProjectedEntityView[], overlays: AoeVoxelOverlayInput = OVERLAYS) {
  const adapter = new AoeVoxelAdapter({ models: true });
  return {
    ground: packDeGround(entities, overlays.frame, 0.6),
    snapshot: adapter.createSnapshot(entities, 1_000, overlays),
  };
}

describe('fog of war on the world canvas', () => {
  it('builds a map whose explored rim crosses every kind of boundary the pipeline blends', () => {
    // Guards the fixture: each blend path fires only across a change of kind,
    // so without these boundaries on the rim the main case would pass vacuously.
    const rimKinds = new Set<string>();
    let wetSand = 0;
    let shallowBand = 0;
    for (const { x, y } of UNEXPLORED) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inMap(nx, ny) || !EXPLORED.has(cellIndex(nx, ny))) continue;
        if (kindAt(x, y) !== kindAt(nx, ny)) rimKinds.add(`${kindAt(x, y)}|${kindAt(nx, ny)}`);
        if (kindAt(x, y) === 'water' && kindAt(nx, ny) !== 'water') wetSand += 1;
      }
      // The shallow-water band reads land up to two cells away, diagonals too.
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (!inMap(nx, ny) || !EXPLORED.has(cellIndex(nx, ny))) continue;
          if (kindAt(x, y) !== 'water' && kindAt(nx, ny) === 'water') shallowBand += 1;
        }
      }
    }
    expect(rimKinds.size, [...rimKinds].join(' ')).toBeGreaterThanOrEqual(9);
    expect(wetSand).toBeGreaterThan(0);
    // In the edge frame, visible water borders unexplored land: that is where
    // surf would grow if the chart read unexplored neighbours.
    let visibleWaterByUnexploredLand = 0;
    for (const index of EXPLORED) {
      const x = index % SIZE;
      const y = Math.floor(index / SIZE);
      if (kindAt(x, y) !== 'water') continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (inMap(nx, ny) && !EXPLORED.has(cellIndex(nx, ny)) && kindAt(nx, ny) !== 'water') {
          visibleWaterByUnexploredLand += 1;
        }
      }
    }
    expect(visibleWaterByUnexploredLand).toBeGreaterThan(0);
    expect(shallowBand).toBeGreaterThan(0);
    expect(UNEXPLORED.length).toBe(SIZE * SIZE - 25);
  });

  it('leaves unknown cells empty and black in the ground textures', () => {
    const { ground } = snapshotFor(map());
    // Red carries a constant dim level for the edge filter. The known,
    // dirt and water masks must all be zero, as must the terrain kind.
    for (const { x, y } of UNEXPLORED) {
      const offset = 4 * cellIndex(x, y);
      expect(ground.cells[offset]).toBe(0);
      expect(ground.fields.slice(offset, offset + 4)).toEqual(new Uint8Array([153, 0, 0, 0]));
    }
  });

  const frames = [
    ['behind an explored ring', OVERLAYS],
    ['beside visible ground', EDGE_OVERLAYS],
  ] as const;
  for (const [frameName, overlays] of frames) {
    it(`draws the same world whatever an unexplored cell holds, ${frameName}`, () => {
      const baseline = snapshotFor(map(), overlays);
      const leaks: string[] = [];
      for (const { x, y } of UNEXPLORED) {
        for (const kind of KINDS) {
          if (kind === kindAt(x, y)) continue;
          const changed = snapshotFor(map({ x, y, kind }), overlays);
          try {
            expect(changed).toEqual(baseline);
          } catch {
            leaks.push(`${String(x)},${String(y)} ${kindAt(x, y)}->${kind}`);
          }
        }
      }
      expect(leaks, 'unexplored cells whose content changed the snapshot').toEqual([]);
    });
  }

  it('keeps terrain kind and the correct brightness on every known tile', () => {
    const { ground } = snapshotFor(map());
    for (const id of EXPLORED) {
      expect(ground.cells[id * 4]).toBeGreaterThan(0);
      expect(ground.fields[id * 4]).toBe(VISIBLE.has(id) ? 255 : Math.round(.6 * 255));
    }
  });
});
