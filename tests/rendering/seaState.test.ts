import type { DataTexture } from 'three';
import { describe, expect, it } from 'vitest';

import { AoeDeGround } from '../../src/rendering/voxel/aoeDeGround';
import { DE_GROUND_KIND_CODE, type DeGroundData } from '../../src/rendering/voxel/aoeDeGroundData';
import type { DeGroundUniforms } from '../../src/rendering/voxel/aoeDeGroundShader';
import { seaChart, coastDistance, sampleWaves, WaveClock } from '../../src/rendering/voxel/seaState';
import { RIPPLE_SIZE, windRipples } from '../../src/rendering/voxel/windRipples';

function chart(...rows: string[]): DeGroundData {
  const width = rows[0]!.length;
  const height = rows.length;
  const cells = new Uint8Array(width * height * 4);
  const fields = new Uint8Array(cells.length);
  for (const [i, c] of [...rows.join('')].entries()) {
    cells[4 * i] = c === '.' ? DE_GROUND_KIND_CODE.water : c === '?' ? 0 : DE_GROUND_KIND_CODE.grass;
  }
  return { width, height, cells, fields };
}

describe('coastal depth from known ground', () => {
  it('measures both sides of islands, corners and open water in 32nds of a cell', () => {
    const distances = coastDistance(chart('..#..', '.....', '.....'));
    expect([...distances]).toEqual([64, 32, 0, 32, 64, 77, 45, 32, 45, 77, 90, 77, 64, 77, 90]);
    expect([...coastDistance(chart('....?', '.??..'))]).toEqual(Array(10).fill(255));
    expect([...coastDistance(chart('..#..........'))].slice(-3)).toEqual([255, 255, 255]);
  });

  it('does not wrap between rows or paint a coast at a fog boundary', () => {
    expect([...coastDistance(chart('...#', '....'))][4]).toBe(109);
    expect(coastDistance(chart('...#', '.??.'))).toEqual(coastDistance(chart('...#', '....')));
  });

  it('keeps depth on fog or dirt updates and restores the previous coast and time on rollback', () => {
    const ground = new AoeDeGround();
    const u = ground.mesh.material.userData.deGroundUniforms as DeGroundUniforms;
    const a = chart('...#', '....');
    ground.update(a, 1_655);
    const texture = u.deCoast.value as DataTexture;
    const version = texture.version;
    const field = ground.coastField;
    expect(ground.coastField?.data).toBe(texture.image.data);
    const bytes = [...(texture.image.data as Uint8Array)];
    const phases = u.deWavePhase.value.clone();
    a.cells[13] = 213;
    a.fields[4] = 128;
    a.cells[12] = DE_GROUND_KIND_CODE.forest; // Same coast.
    a.cells[16] = 0; // Unknown and water are both open.
    ground.update(a, 3_650);
    expect(u.deCoast.value).toBe(texture);
    expect(texture.version).toBe(version);
    expect(ground.coastField).toBe(field);
    expect(u.deWavePhase.value).not.toEqual(phases);
    ground.update(a, 1_655);
    const update = ground.beginUpdate();
    ground.update(chart('....', '#...'), 3_650);
    expect(ground.coastField).not.toBe(field);
    expect([...field!.data]).toEqual(bytes);
    expect([...((u.deCoast.value as DataTexture).image.data as Uint8Array)]).not.toEqual(bytes);
    ground.update(chart('...'), 6_000);
    update.rollback();
    expect(ground.coastField).toBe(field);
    expect(u.deCoast.value).toBe(texture);
    expect([...(texture.image.data as Uint8Array)]).toEqual(bytes);
    expect(u.deWavePhase.value).toEqual(phases);
    ground.dispose();
    expect(u.deCoast.value).toBeNull();
    expect(ground.coastField).toBeUndefined();
  });
});

it('falls back to open water for empty and zero-width charts', () => {
  const clock = new WaveClock();
  clock.set(1517);
  const sample = () => sampleWaves(clock, 2.5, 2.5);
  const sea = sample();
  for (const empty of [chart(''), chart('', '')]) {
    clock.coast = seaChart(empty);
    expect(sample()).toEqual(sea);
  }
});

describe('directional wave field', () => {
  it('bakes repeatable, centred wind slopes and focused highlights', () => {
    const tile = windRipples();
    expect(tile).toHaveLength(RIPPLE_SIZE * RIPPLE_SIZE * 4);
    const again = windRipples();
    expect(again).not.toBe(tile);
    expect(again.every((v, i) => v === tile[i])).toBe(true);
    const sums = [0, 0];
    let bright = 0,
      dark = 0;
    for (let i = 0; i < tile.length; i += 4) {
      sums[0]! += tile[i]!;
      sums[1]! += tile[i + 1]!;
      if (tile[i + 2]! > 175) bright++;
      if (tile[i + 2]! < 40) dark++;
    }
    for (const sum of sums) expect(sum / RIPPLE_SIZE ** 2).toBeCloseTo(127.5, 1);
    expect(bright).toBeGreaterThan(300);
    expect(dark).toBeGreaterThan(bright);
  });

  it('uses the derivative of the moving surface, even after a long replay seek', () => {
    const clock = new WaveClock();
    const at = (x: number, z: number) => sampleWaves(clock, x, z);
    clock.set(73_556_125);
    const saved = at(3.5, 19);
    for (const t of [0, 75.5, 800, 73_556_125]) {
      clock.set(t);
      const p = at(3.5, 19);
      const h = 0.00001;
      expect(p.dx).toBeCloseTo((at(3.5 + h, 19).height - at(3.5 - h, 19).height) / (2 * h), 6);
      expect(p.dz).toBeCloseTo((at(3.5, 19 + h).height - at(3.5, 19 - h).height) / (2 * h), 6);
      expect(Math.abs(p.height)).toBeLessThan(0.075);
      expect(clock.phase.toArray().every((v) => Math.abs(v) <= Math.PI * 2)).toBe(true);
      if (t === 800) expect(p.height).not.toBeCloseTo(saved.height, 4);
    }
    expect(at(3.5, 19)).toEqual(saved);
  });
});

describe('exposure to wind across connected water', () => {
  it('calms a sheltered pool and breaks the wind behind a headland', () => {
    const lake = seaChart(chart('#####', '##.##', '#####'));
    const inlet = seaChart(
      chart('.....#......', '.....#......', '.....#......', '.....#......', '.....#......', '.....#......'),
    );
    const i = 4 * 7;
    expect(lake.data[i]).toBe(32);
    expect(lake.data[i + 1]).toBeLessThan(53);
    expect(lake.data[i + 3]).toBeLessThan(36);
    const open = 4 * (3 * 12 + 2),
      lee = 4 * (3 * 12 + 6);
    expect(inlet.data[open + 1]).toBe(255);
    expect(inlet.data[lee + 1]).toBeLessThan(100);
    expect(inlet.data[lee + 1]).toBeLessThan(inlet.data[lee + 2]);
    expect(inlet.data[4 * (3 * 12 + 5) + 1]).toBe(0);
  });
  it('respects map boundaries and never reads unknown terrain as a breakwater', () => {
    expect(seaChart(chart('..?.', '?...')).data).toEqual(seaChart(chart('....', '....')).data);
    expect(seaChart(chart('....#', '.....')).data[4 * 5 + 1]).toBe(255);
  });
  it('samples the same local amplitudes at the hull, with a continuous slope and reproducible rewind', () => {
    const ocean = new WaveClock(),
      pool = new WaveClock();
    pool.coast = seaChart(chart('#####', '#...#', '#...#', '#####'));
    const at = (x: number, z: number) => sampleWaves(pool, x, z);
    let rough = 0,
      quiet = 0;
    for (let i = 0; i < 100; i++) {
      ocean.set(142 * i);
      pool.set(142 * i);
      rough += sampleWaves(ocean, 2.2, 1.7).height ** 2;
      quiet += at(2.2, 1.7).height ** 2;
    }
    expect(quiet).toBeGreaterThan(0);
    expect(quiet).toBeLessThan(rough * 0.23);
    const h = 0.00001,
      p = at(2.2, 1.7);
    expect(p.dx).toBeCloseTo((at(2.2 + h, 1.7).height - at(2.2 - h, 1.7).height) / (2 * h), 6);
    expect(p.dz).toBeCloseTo((at(2.2, 1.7 + h).height - at(2.2, 1.7 - h).height) / (2 * h), 6);
    pool.set(0);
    pool.set(142 * 99);
    expect(at(2.2, 1.7)).toEqual(p);
  });
});
