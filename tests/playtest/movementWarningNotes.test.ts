import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { movementWarningNotes } from '../../src/game/playtest/movementWarningNotes';
import { type OracleViolation } from '../../src/game/playtest/types';
import { AI_OWNER_2_STATE, baseEnvelope, diffWith, emptyTicks, makeBundle, pinnedViolations, tickEntry } from './pinnedOracleTestKit';

const worker = { owner: 2, unitType: 'villager' };
const cargo = (carriedAmount: number) => ({ carriedAmount, task: 'to-resource' });
const components = { unit: [[7, worker]], position: [[7, { x: 4, y: 5 }]], gatherer: [[7, cargo(0)]] };
const step = (tick: number, fields: Record<string, unknown>) => tickEntry(tick, diffWith(tick, fields));
const carrying = (n: number) => ({ gatherer: { set: [[7, cargo(n)]] } });
const wait = (start: number, now: number) => ({
  unitTransform: { set: [[7, { trafficAttemptTick: now, trafficProgressTick: start }]] },
});
function warning(start: number, durationTicks: number): OracleViolation {
  return {
    oracle: 'no-pinned-or-oscillating-units', severity: 'medium', tick: start,
    message: 'confined', details: { entity: 7, sinceTick: start, durationTicks },
  };
}

describe('observed work beside a movement warning', () => {
  it('keeps a real warning and distinguishes short hauls from a later wait', () => {
    const ticks = emptyTicks(1, 2000);
    ticks[9] = step(10, carrying(1));
    ticks[99] = step(100, carrying(2));
    ticks[249] = step(250, carrying(0));
    ticks[1699] = step(1700, { ...carrying(0), ...wait(1200, 1699) });
    const bundle = makeBundle({
      initialSnapshotState: AI_OWNER_2_STATE, initialSnapshotComponents: components, ticks, endTick: 2000,
    });
    const rows = pinnedViolations(bundle);
    const copy = structuredClone(rows);
    expect(rows).toHaveLength(1);
    const notes = movementWarningNotes(bundle, rows);
    expect(notes.get(rows[0]!)).toBe(
      'P2 villager · cargo rose 2 times in 4 updates · longest gap 1750 ticks · peak wait 499 ticks',
    );
    expect(rows).toEqual(copy);
    expect(pinnedViolations(bundle)).toEqual(copy);
  });

  it('adds the note to the report without hiding a separate match failure', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aoe2-movement-note-'));
    try {
      const prefix = join(dir, 'sample');
      const ticks = emptyTicks(1, 1500);
      ticks[1499] = step(1500, { ...carrying(1), ...wait(1450, 1499) });
      const bundle = makeBundle({
        initialSnapshotState: AI_OWNER_2_STATE, initialSnapshotComponents: components, ticks, endTick: 1500,
      });
      writeFileSync(prefix + '.json', JSON.stringify(bundle));
      writeFileSync(prefix + '.envelope.json', JSON.stringify({
        ...baseEnvelope, stopReason: 'maxTicks', ticksRun: 1500,
      }));
      const result = spawnSync(process.execPath, [
        '--import', 'tsx', 'scripts/run-oracles.mjs', '--in', prefix,
      ], { encoding: 'utf8' });
      expect(result.status, result.stderr).toBe(1);
      const report = readFileSync(join(prefix + '-report', 'REPORT.md'), 'utf8');
      expect(report).toContain('high=1 medium=1 low=0');
      expect(report).toContain('peak wait 49 ticks');
      expect(report).toContain('| match-completes | high |');
      expect(report).toMatch(/\| no-pinned-or-oscillating-units \| medium \| .* · P2 villager · cargo rose 1 time in 1 update/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    ['inside the box', { position: { set: [[7, { x: 5, y: 5 }]] } }, true],
    ['outside the box', { position: { set: [[7, { x: 12, y: 5 }]] } }, false],
    ['without a position', { position: { removed: [7] } }, false],
    ['with a new owner', { unit: { set: [[7, { ...worker, owner: 3 }]] } }, false],
    ['with no unit', { unit: { removed: [7] } }, false],
  ] as const)('ends a recording %s and counts the last observation only if still present', (_end, change, included) => {
    const ticks = emptyTicks(1, 1500);
    ticks[249] = step(250, { position: { set: [[7, { x: 4, y: 6 }]] } });
    ticks[1499] = step(1500, { ...carrying(1), ...wait(1400, 1499), ...change });
    const bundle = makeBundle({
      initialSnapshotState: AI_OWNER_2_STATE, initialSnapshotComponents: components, ticks, endTick: 1500,
    });
    const rows = pinnedViolations(bundle);
    expect(rows).toHaveLength(1);
    const note = movementWarningNotes(bundle, rows).get(rows[0]!);
    expect(note).toBe(included
      ? 'P2 villager · cargo rose 1 time in 1 update · longest gap 1500 ticks · peak wait 99 ticks'
      : 'P2 villager · no comparable cargo updates');
  });

  it('bounds a note to the start cell and excludes a change when leaving the span', () => {
    const row = warning(100, 50);
    const bundle = makeBundle({
      initialSnapshotComponents: components, endTick: 200, ticks: [
        step(10, carrying(8)), step(100, carrying(10)), step(119, carrying(0)),
        step(140, { ...carrying(1), ...wait(20, 139) }), step(150, carrying(9)),
      ],
    });
    expect(movementWarningNotes(bundle, [row]).get(row))
      .toBe('P2 villager · cargo rose 1 time in 2 updates · longest gap 21 ticks · peak wait 39 ticks');
  });

  it('does not carry cargo across a conversion or a position or gatherer gap', () => {
    const old = warning(0, 100);
    const next = warning(100, 100);
    const bundle = makeBundle({
      initialSnapshotComponents: components, endTick: 200, ticks: [
        step(2, carrying(5)), step(100, { unit: { set: [[7, { ...worker, owner: 3 }]] } }),
        step(101, carrying(7)), step(109, { position: { removed: [7] } }),
        step(115, { ...carrying(9), position: { set: [[7, { x: 7, y: 6 }]] } }),
        step(125, { gatherer: { removed: [7] } }), step(126, carrying(10)), step(130, carrying(0)),
      ],
    });
    const notes = movementWarningNotes(bundle, [next, old]);
    expect(notes.get(old)).toContain('P2 villager · cargo rose 1 time in 1 update');
    expect(notes.get(next)).toContain('P3 villager · cargo rose 0 times in 4 updates');
  });

  it('reports unavailable evidence on older recordings and ignores unrelated checks', () => {
    const span = warning(0, 100);
    const bundle = makeBundle({ initialSnapshotComponents: components, endTick: 100 });
    const notes = movementWarningNotes(bundle, [span, { ...span, oracle: 'another-test' }]);
    expect([...notes.values()]).toEqual(['P2 villager · no comparable cargo updates']);
  });
});
