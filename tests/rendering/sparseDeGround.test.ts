// CPU-only contract. Compare every RGBA byte and count actual texel writes, without time limits on a frame.
// Real opening frames cover the two current performance fixtures. Controlled edits force transitions a brief
// match might never see. Shader sampling and WebGL restoration are separate browser responsibilities.
import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { joinProjectedEntityLists } from '../../src/game/simulation/projectedEntityLists';
import type { ProjectedEntityView, ProjectedFrameView } from '../../src/game/simulation/types';
import { AoeDeGround } from '../../src/rendering/voxel/aoeDeGround';
import { packDeGround, type DeGroundData } from '../../src/rendering/voxel/aoeDeGroundData';
import { KeptDeGroundPacking } from '../../src/rendering/voxel/aoeDeGroundPacking';
import { createDeTinySizedBridge } from '../helpers/deTinySizedWorld';
import { terrain } from './helpers/fakeVoxelRuntime';

function differences(a: DeGroundData | null, b: DeGroundData): number {
  if (!a || a.width !== b.width || a.height !== b.height) return b.width * b.height;
  let changed = 0;
  for (let i = 0; i < b.cells.length; i += 4) {
    for (let channel = i; channel < i + 4; channel++) {
      if (a.cells[channel] !== b.cells[channel] || a.fields[channel] !== b.fields[channel]) {
        changed++;
        break;
      }
    }
  }
  return changed;
}

function expectBytes(actual: DeGroundData, expected: DeGroundData) {
  expect([actual.width, actual.height, actual.cells.length, actual.fields.length])
    .toEqual([expected.width, expected.height, expected.cells.length, expected.fields.length]);
  expect(differences(actual, expected)).toBe(0);
}

function trace() {
  const packing = new KeptDeGroundPacking();
  let previous: { actual: DeGroundData; expected: DeGroundData } | null = null;
  return (entities: ProjectedEntityView[], frame: ProjectedFrameView, brightness = 0.61) => {
    const expected = packDeGround(entities, frame, brightness);
    const actual = packing.pack(entities, frame, brightness);
    expectBytes(actual, expected);
    if (previous) expectBytes(previous.actual, previous.expected);
    const changed = differences(previous?.expected ?? null, expected);
    expect(packing.packedCells).toBe(changed);
    previous = { actual, expected };
    return changed;
  };
}

function fog(width: number, height: number, exploredCells: number[], visibleCells: number[]): ProjectedFrameView {
  return { mapWidth: width, mapHeight: height, exploredCells, visibleCells } as ProjectedFrameView;
}

const tile = (x: number, y: number): ProjectedEntityView => ({ ...terrain(), x, y, entityType: 'grass' });
const house = (x: number, y: number): ProjectedEntityView => ({
  ...tile(x, y), kind: 'building', layer: 'building', entityType: 'house', footprintWidth: 2, footprintHeight: 2,
});

describe('Natural ground repacks only changed texels', () => {
  for (const [size, start] of [
    [2160, () => createSimulationBridge('aoe2-prototype', { forceAiForOwners: new Set([1]) })],
    [14400, createDeTinySizedBridge],
  ] as const) {
    it(`matches a full pack before and during the first 24 ticks on ${size} cells`, () => {
      const game = start();
      const check = trace();
      const first = game.getRenderState();
      expect(check(first.entities, first.frame!)).toBe(size);
      expect(check(first.entities, first.frame!)).toBe(0);
      let work = 0;
      for (let i = 0; i < 24; i++) {
        game.step(100);
        const { entities, frame } = game.getRenderState();
        work += check(entities, frame!);
        expect(check(entities, frame!)).toBe(0);
      }
      expect(work).toBeLessThan(size);
      expect(check(first.entities, first.frame!)).toBeLessThan(size);
    });

    it(`repaints exactly one cell for a local change among ${size}`, () => {
      const width = size === 2160 ? 60 : 120;
      const tiles = Array.from({ length: size }, (_, i) => tile(i % width, Math.floor(i / width)));
      const all = tiles.map((_, i) => i);
      const frame = fog(width, size / width, all.slice(), all.slice());
      const check = trace();
      expect(check(tiles, frame)).toBe(size);
      frame.visibleCells.splice(size / 2, 1);
      expect(check(tiles, frame)).toBe(1);
      tiles[size - 1]!.entityType = 'water';
      expect(check(tiles, frame)).toBe(1);
      frame.exploredCells.pop();
      expect(check(tiles, frame)).toBe(1);
      tiles[size - 1]!.entityType = 'forest';
      expect(check(tiles, frame)).toBe(0);
      frame.exploredCells.push(size - 1);
      expect(check(tiles, frame)).toBe(1);
      expect(check(tiles, frame, 1)).toBe(1);
      expect(check(tiles, frame, 0.99)).toBe(1);
      expect(check(tiles, frame, 0.989)).toBe(0);
    });
  }

  it('keeps exact fog and footprint values even when the same camera frame and buildings change in place', () => {
    const tiles = Array.from({ length: 30 }, (_, i) => tile(i % 6, Math.floor(i / 6)));
    const a = house(1, 1), b = house(3, 2);
    const entities = joinProjectedEntityLists(tiles, [a, b]);
    const frame = fog(6, 5, tiles.map((_, i) => i), [0, 2, 3, 7]);
    const check = trace();
    check(entities, frame);
    frame.visibleCells[2] = 6;
    expect(check(entities, frame)).toBe(2);
    frame.exploredCells[9] = 2;
    expect(check(entities, frame)).toBe(1);
    a.x = 2;
    expect(check(entities, frame)).toBeGreaterThan(0);
    b.footprintWidth = 1;
    expect(check(entities, frame)).toBeGreaterThan(0);
    a.isMemory = true;
    expect(check(entities, frame)).toBe(0);
    tiles[18]!.entityType = 'water';
    expect(check(entities, { ...frame })).toBe(1);
    expect(check(joinProjectedEntityLists(tiles, [a]), frame)).toBeGreaterThan(0);
    expect(check(joinProjectedEntityLists(tiles, []), frame)).toBeGreaterThan(0);
    frame.visibleCells.length = 0;
    frame.exploredCells.length = 0;
    check(entities, frame);
    expect(check(tiles, frame)).toBe(0);
    frame.mapHeight = 6;
    frame.mapWidth = 5;
    const resized = tiles.map((_, i) => tile(i % 5, Math.floor(i / 5)));
    expect(check(resized, frame)).toBe(30);
  });

  it('contains a bad frame, keeps unexplored kinds private and agrees across reversal, null fog and rollback', () => {
    const ground = new AoeDeGround();
    const packing = new KeptDeGroundPacking();
    const tiles = [tile(0, 0), tile(1, 0), tile(2, 0), house(1, 0)];
    const frame = fog(3, 1, [0], [0]);
    tiles[1]!.entityType = 'house';
    const before = packing.pack(tiles, frame, 0.52);
    ground.update(before);
    const { deCells, deFields } = ground.mesh.material.userData.deGroundUniforms;
    frame.exploredCells.push(1);
    expect(() => packing.pack(tiles, frame, 0.52)).toThrow(/has kind/);
    tiles[1]!.entityType = 'water';
    const accepted = packDeGround(tiles, frame, 0.52);
    const update = ground.beginUpdate();
    ground.update(packing.pack(tiles, frame, 0.52));
    expect(deCells.value.image.data).toEqual(accepted.cells);
    expect(deFields.value.image.data).toEqual(accepted.fields);
    update.rollback();
    expect(deCells.value.image.data).toEqual(before.cells);
    expect(deFields.value.image.data).toEqual(before.fields);
    expectBytes(packing.pack(tiles, null, 0.52), packDeGround(tiles, null, 0.52));
    frame.exploredCells.pop();
    expectBytes(packing.pack(tiles, frame, 0.52), before);
    ground.dispose();
  });

  it('observes every channel on repeated uploads, including unaligned views and one-byte changes', () => {
    const g = new AoeDeGround();
    const slice = (offset: number) => new Uint8Array(21).subarray(offset, offset + 16);
    for (const offset of [1, 0, 3, 4]) {
      const data = { width: 2, height: 2, cells: slice(offset), fields: slice(offset) };
      g.update(data);
      const { deCells, deFields } = g.mesh.material.userData.deGroundUniforms;
      for (const [channel, texture] of [['cells', deCells], ['fields', deFields]] as const) {
        const bytes = data[channel];
        for (let i = 0; i < bytes.length; i++) {
          const version = texture.value.version;
          bytes[i] = 255;
          g.update(data);
          g.update(data);
          expect(texture.value.version).toBe(version + 1);
          expect(texture.value.image.data).toEqual(bytes);
        }
      }
    }
    g.dispose();
  });

  it('handles irregular terrain order, overlap, missing views, duplicate fog and invalid inputs after a valid frame', () => {
    const frame = fog(4, 2, [2, 0, 3, 3, 6], [0, 2, 5]);
    const water = { ...tile(0, 0), entityType: 'water' as const };
    const crossed = [tile(2, 0), house(0, 0), water, tile(3, 0), tile(0, 0)];
    const check = trace();
    check([], frame);
    check(crossed, frame);
    check(crossed.reverse(), frame);
    check([], frame);
    const packer = new KeptDeGroundPacking();
    packer.pack(crossed, frame, 0.5);
    expect(() => packer.pack([...crossed, tile(2, 1.5)], frame, 0.5)).toThrow(/not a whole cell/);
    expect(() => packer.pack(crossed, frame, NaN)).toThrow(/from 0 to 1/);
    expectBytes(packer.pack(crossed, frame, 0.5), packDeGround(crossed, frame, 0.5));
  });
});
