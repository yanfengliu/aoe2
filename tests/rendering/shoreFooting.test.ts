// Feet, selection markers and picks must use the same dry (or wet) root.
// Test the presentation boundary, leaving commands and fine-grid samples alone.
import { describe, expect, it } from 'vitest';
import { joinProjectedEntityLists } from '../../src/game/simulation/projectedEntityLists';
import type { ProjectedEntityView as View, ProjectedFrameView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { worldToIso } from '../../src/rendering/isometricProjection';
import { unitTravelSample } from '../../src/rendering/displayedUnitSpacing';

const actor = (x: number, y: number, ship = false, id = 211): View => ({
  x, y, id, generation: 1, owner: 1, kind: 'unit', layer: 'unit',
  entityType: ship ? 'fishing-ship' : 'villager', footprintWidth: 1, footprintHeight: 1,
  tint: 0x1633aa, size: 1, selected: true, visualVariant: 'default',
  currentHp: 25, maxHp: 25, isMemory: false,
});
const tile = (x: number, y: number, water = false): View => ({
  ...actor(x, y), kind: 'tile', layer: 'terrain', entityType: water ? 'water' : 'grass',
  selected: false, id: y * 60 + x, owner: null, currentHp: null, maxHp: null,
});

function sight(tiles: View[], width = 60): ProjectedFrameView {
  const visible = tiles.map(cell => cell.y * width + cell.x);
  return {
    tick: 17, seed: 'shore', playerId: 1, mapWidth: width, mapHeight: 36,
    visibleCells: visible, exploredCells: [...visible], recentUnitDeaths: [], projectiles: [],
  };
}

function draw(tiles: View[], units: View[], frame = sight(tiles)) {
  const displayed = createDisplayedPositionSmoother();
  return displayed.apply(joinProjectedEntityLists(tiles, units), frame.tick, 0, frame).slice(tiles.length);
}

describe('shoreline positions in the presented frame', () => {
  it('keeps the woodcutter beside the pond on land at the last fine step', () => {
    // The 50-minute town. At (15.75, 18.75) the centred feet fell in
    // water at (16, 19), though the unit occupies grass at (15, 18).
    const land = [tile(15, 18), tile(15, 19), tile(16, 18, true), tile(16, 19, true)];
    const worker = Object.freeze(actor(15.75, 18.75));
    const [shown] = draw(land, [worker]);
    expect(shown!.x + 0.5).toBeLessThan(15.88);
    expect(shown!.x).toBeGreaterThanOrEqual(worker.x - 0.44);
    expect(unitTravelSample(shown!)).toEqual(worker);
  });

  it.each([false, true])('keeps every fine slot and corner on the correct side (ship %s)', ship => {
    for (let mask = 1; mask <= 7; mask++) {
      const bank = [tile(5, 5, ship), tile(6, 5, ship !== !!(mask & 1)),
        tile(5, 6, ship !== !!(mask & 2)), tile(6, 6, ship !== !!(mask & 4))];
      for (let i = 0; i < 16; i++) {
        const input = actor(5 + (i % 4) / 4, 5 + Math.floor(i / 4) / 4, ship);
        const [out] = draw(bank, [input]);
        const x = Math.floor(out!.x + .5), y = Math.floor(out!.y + .5);
        expect(bank.find(t => t.x === x && t.y === y)?.entityType).toBe(ship ? 'water' : 'grass');
        expect(Math.max(Math.abs(input.x - out!.x), Math.abs(input.y - out!.y))).toBeLessThan(.5);
      }
    }
  });

  it('keeps a full crew distinct beside the water, even at the edge of the world', () => {
    const units = Array.from({ length: 16 }, (_, i) => actor(59.75, 2.75, false, i + 1));
    const shown = draw([tile(59, 2), tile(59, 3, true)], units);
    expect(shown.every(p => p.x + .5 < 60 && p.y + .5 < 3)).toBe(true);
    expect(new Set(shown.map(p => p.x.toFixed(4) + ',' + p.y.toFixed(4))).size).toBe(16);
  });

  it('eases along a bank and around either end without a jump through a cell seam', () => {
    for (const alongX of [false, true]) {
      for (const mask of [1, 2, 3]) {
        const land = [tile(5, 5), tile(6, 6, !!(mask & 2)),
          tile(6, 5, !alongX && !!(mask & 1)), tile(5, 6, alongX && !!(mask & 1))];
        const seen = sight(land);
        const displayed = createDisplayedPositionSmoother();
        let last: View | undefined;
        for (let i = 0; i <= 5; i++) {
          const moving = 5 + i / 4;
          const unit = alongX ? actor(moving, 5.75) : actor(5.75, moving);
          const entities = joinProjectedEntityLists(land, [unit]);
          for (let step = 0; step < 18; step++) {
            const time = i * 3 + step / 6;
            const tick = Math.floor(time);
            const out = displayed.apply(entities, tick, time - tick, seen).at(-1)!;
            if (last) {
              const distance = Math.hypot(out.x - last.x, out.y - last.y);
              expect(distance).toBeLessThan(.05);
            }
            const x = Math.floor(out.x + .5), y = Math.floor(out.y + .5);
            expect(land.find(t => t.x === x && t.y === y)?.entityType).toBe('grass');
            last = out;
          }
        }
      }
    }
  });

  it.each([false, true])('keeps two figures at a blocked corner independently readable (ship %s)', ship => {
    const land = [tile(5, 5, ship), tile(6, 5, !ship), tile(5, 6, !ship), tile(6, 6, !ship)];
    const units = [1, 9].map(id => actor(5.75, 5.75, ship, id));
    const shown = draw(land, units);
    const [a, b] = shown.map(e => worldToIso(e.x + .5, e.y + .5));
    expect(shown.every(e => e.x + .5 < 6 && e.y + .5 < 6)).toBe(true);
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(10);
  });

  it('keeps crowd spacing continuous when two walkers reach a bank together', () => {
    for (const alongX of [false, true]) {
      for (const mask of [1, 2, 3]) {
        const land = [tile(5, 5), tile(6, 6, !!(mask & 2)),
          tile(6, 5, !alongX && !!(mask & 1)), tile(5, 6, alongX && !!(mask & 1))];
        const seen = sight(land);
        const displayed = createDisplayedPositionSmoother();
        const last = new Map<number, View>();
        for (let i = 0; i <= 5; i++) {
          const moving = 5 + i / 4;
          const units = [1, 9].map(id => actor(alongX ? moving : 5.75, alongX ? 5.75 : moving, false, id));
          const entities = joinProjectedEntityLists(land, units);
          for (let step = 0; step < 18; step++) {
            const time = i * 3 + step / 6;
            const tick = Math.floor(time);
            for (const out of displayed.apply(entities, tick, time - tick, seen).slice(land.length)) {
              const prev = last.get(out.id);
              if (prev) expect(Math.hypot(out.x - prev.x, out.y - prev.y)).toBeLessThan(.055);
              const x = Math.floor(out.x + .5), y = Math.floor(out.y + .5);
              expect(land.find(t => t.x === x && t.y === y)?.entityType).toBe('grass');
              last.set(out.id, out);
            }
          }
        }
      }
    }
  });

  it('forgets ground revealed by a different viewer, timeline or map', () => {
    const origin = tile(3, 3), wet = tile(4, 3, true);
    const worker = actor(3.75, 3.5);
    const land = [origin, wet];
    const entities = joinProjectedEntityLists(land, [worker]);
    const shown = createDisplayedPositionSmoother();
    const clear = sight(land);
    const fog = { ...sight([origin]), playerId: 2 };
    expect(shown.apply(entities, 17, .2, clear).at(-1)!.x).toBeLessThan(3.5);
    expect(shown.apply(entities, 17, .2, fog).at(-1)).toEqual(worker);
    const memory = { ...clear, visibleCells: [] };
    expect(shown.apply(entities, 18, 0, memory).at(-1)!.x).toBeLessThan(3.5);
    expect(shown.apply(entities, 4, 0, fog).at(-1)).toEqual(worker);
    expect(shown.apply(entities, 5, 0, clear).at(-1)!.x).toBeLessThan(3.5);
    const plain = joinProjectedEntityLists([origin, tile(4, 3)], [worker]);
    expect(shown.apply(plain, 5, .5, clear).at(-1)).toEqual(worker);
    expect(shown.apply(entities, 5, .5, null).at(-1)).toEqual(worker);
  });

  it('ignores hidden water and leaves the open field unchanged', () => {
    const unit = actor(9.75, 6.75);
    const land = [tile(9, 6), tile(10, 6), tile(9, 7), tile(10, 7)];
    expect(draw(land, [unit])).toEqual([unit]);
    const hidden = tile(10, 7, true);
    Object.defineProperty(hidden, 'entityType', { get() { throw Error('Read unexplored terrain'); } });
    const known = land.slice(0, 3);
    expect(draw([...known, hidden], [unit], sight(known))).toEqual([unit]);
    expect(draw([...known, hidden], [unit], sight(known, 1_000_000_000))).toEqual([unit]);
  });
});
