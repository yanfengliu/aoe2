// A scout that reaches the far edge of its own wander box must keep roaming.
//
// It did not. The box is expressed in GRID cells and enforced in FINE units,
// and the far edge converted as `maxX * UNIT_SUBGRID_RESOLUTION` — which is
// the FIRST fine slot of the last legal cell, not the last. Cell 32 spans fine
// 128..131, so clamping to 128 squeezed the scout on that edge: every outward
// step was flipped by the reflection and snapped back by the clamp. The near
// edge is unaffected, because `minX * RESOLUTION` genuinely is that cell's
// first fine slot — which is why this survived: half of every bound was right.
//
// Found while adding wolves to generated maps. A wolf chase left an AI scout
// at its box corner and it never scouted again. The wolf was incidental — this
// reproduces with no wildlife anywhere on the map.
//
// WHICH CORNER PROVES WHAT, measured on `aoe2-canary`, distinct cells visited
// in 1,200 ticks, before this fix vs after:
//
//   (maxX, maxY)   19 → 57   <- the only case that DETECTS the defect
//   (minX, maxY)   29 → 29   unchanged
//   (minX, minY)   13 → 13   unchanged
//   (maxX, minY)    2 →  2   a SEPARATE, still-open defect
//
// The first version of this file asserted a flat `>= 8` across three corners
// and its defect-register entry claimed it red-checked. Review measured that
// and it was false: all three cleared 8 against the unfixed code, because the
// bar sat below even the broken value. Only the far corner moves, so only the
// far corner gets a discriminating bar; the other two are regression floors
// and are labelled as such rather than dressed up as detection.
//
// THE FAR CORNER IS DECIDED BY WHERE THE AI BUILDS (work 141, 2026-11-04).
// The same measurement, the far corner, broken bound against fixed:
//
//   6b5e9871 (before work 141)            19 → 57
//   work 141 M1                           19 → 37
//   owner 2's AI economy off, both trees  42 → 53
//
// The broken bound is detected only because the AI's Barracks at (52,19) makes
// a pocket in the box's corner: the squeezed scout bounces there for the whole
// window. With the economy off there is no Barracks, and the broken scout gets
// out (42). With the fixed bound the scout leaves the pocket at about tick 900
// on both trees. Work 141 M1's House at (47,22), placed by tick 800 under DE's
// rule of a House before the AI is housed, then hems it beside the Town
// Center, which is what moved the fixed value from 57 to 37. The scout code is
// untouched. The coordinator approved recalibrating the bar from 40 to 28 on
// 2026-11-04 from these M1 measurements: 28 is the midpoint of 19 and 37, as
// 40 nearly was of 19 and 57. That is the only recalibration. If these numbers
// move again, the case is to be rebuilt on a pocket the fixture itself places,
// with owner 2's AI economy off, so it no longer depends on the AI's buildings.

import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';

interface Bounds { minX: number; maxX: number; minY: number; maxY: number }

// Diagonal moves only connect cells already joined by a cardinal path.
// Check this independently of the patrol's own movement and turn choices.
function connectedCells(
  bounds: Bounds,
  start: { x: number; y: number },
  isOpen: (x: number, y: number) => boolean,
): Set<string> {
  const queue = [start];
  const seen = new Set([`${start.x},${start.y}`]);
  for (const { x, y } of queue) {
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < bounds.minX || nx > bounds.maxX || ny < bounds.minY || ny > bounds.maxY) continue;
      const cell = `${nx},${ny}`;
      if (seen.has(cell) || !isOpen(nx, ny)) continue;
      seen.add(cell);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/** Distinct cells the canary map's AI scout visits in 1,200 ticks when it
 *  starts at `corner`. Two full minutes of game time. */
function cellsRoamedFrom(
  pick: (bounds: Bounds) => { x: number; y: number },
  ticks = 1200,
  mode: 'explore' | 'patrol' | 'sealed pocket' = 'explore',
): number {
  const bridge = createSimulationBridge('aoe2-canary', { renderProjection: 'on-read', disableAiAttacks: mode !== 'explore' });
  const world = bridge.world as { getComponent<T>(id: number, name: string): T | null };
  const scout = bridge
    .getEconomyState()
    .units.find((unit) => unit.owner === 2 && unit.unitType === 'scout');
  expect(scout, 'canary map must seat an AI scout').toBeDefined();

  const bounds = world.getComponent<Bounds>(scout!.id, 'wanderBounds')!;
  const corner = pick(bounds);
  const position = world.getComponent<{ x: number; y: number }>(scout!.id, 'position')!;
  const transform = world.getComponent<{ fineX: number; fineY: number }>(
    scout!.id,
    'unitTransform',
  )!;
  position.x = corner.x;
  position.y = corner.y;
  transform.fineX = corner.x * 4;
  transform.fineY = corner.y * 4;

  const pocket = mode === 'sealed pocket'
    ? connectedCells(bounds, corner, (x, y) => bridge.isCellPassableForUnit(scout!.id, x, y))
    : undefined;
  const visited = new Set<string>();
  for (let tick = 0; tick < ticks; tick += 1) {
    bridge.step(100);
    const now = world.getComponent<{ x: number; y: number }>(scout!.id, 'position');
    if (!now) break;
    visited.add(`${now.x},${now.y}`);
  }
  if (pocket) expect(visited).toEqual(pocket);
  return visited.size;
}

describe('a scout at the edge of its wander box', () => {
  it('keeps roaming from the far corner, which is where the bound was wrong', () => {
    // 28 sits midway between the broken 19 and the fixed 37 (work 141's
    // recalibration from 40, header), so this fails on the old conversion and
    // passes on the new one. It red-checks: reverting the two ceiling
    // expressions in `scoutMovementSystem` drops it to 19.
    const cells = cellsRoamedFrom((bounds) => ({ x: bounds.maxX, y: bounds.maxY }));
    expect(cells, `scout covered only ${cells} cells from the far corner`)
      .toBeGreaterThanOrEqual(28);
  }, 120_000);

  // Floors, NOT detection. These two corners are unmoved by the fix; they are
  // here so a later change to the wander bounds cannot quietly degrade them.
  //
  // They run on a SHORTER horizon than the test above, deliberately. A floor
  // only needs enough ticks to tell roaming from pinning, and these two runs
  // were two thirds of this file's cost — which mattered: the new tests in
  // this change pushed the Windows CI suite from 24 minutes to 34 and starved
  // an unrelated test into its timeout. The discriminating test keeps its full
  // 1,200 ticks because its signal does not exist below that (17 cells against
  // the broken build's 19 at 600 ticks — the gap only opens later).
  it('does not regress at the two corners this fix does not move', () => {
    expect(cellsRoamedFrom((b) => ({ x: b.minX, y: b.maxY }), 400)).toBeGreaterThanOrEqual(15);
    expect(cellsRoamedFrom((b) => ({ x: b.minX, y: b.minY }), 400)).toBeGreaterThanOrEqual(9);
  }, 120_000);

  // A normal game now also has navigation. Test the old patrol in
  // isolation so a path order can't hide an off-by-one in reflection.
  it('roams both open corners and covers the entire sealed pocket with exploration disabled', () => {
    expect(cellsRoamedFrom(b => ({ x: b.maxX, y: b.maxY }), 1200, 'patrol')).toBeGreaterThanOrEqual(28);
    // Only twelve cells in the southwest pocket are connected inside the
    // patrol box. Reaching fifteen here required slipping through a closed
    // diagonal. With exploration enabled above, a route outside the box is legal.
    expect(cellsRoamedFrom(b => ({ x: b.minX, y: b.maxY }), 400, 'sealed pocket')).toBe(12);
    expect(cellsRoamedFrom(b => ({ x: b.minX, y: b.minY }), 400, 'patrol')).toBeGreaterThanOrEqual(9);
  }, 120_000);

  // aiScouting.test.ts covers (maxX, minY), which needs a route
  // outside the patrol box. It is still a two-cell pocket without one.
});
