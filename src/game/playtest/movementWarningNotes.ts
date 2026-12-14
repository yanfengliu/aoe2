// The warning judges position samples. A worker can gain and unload
// supplies inside its box. Put the recorded evidence beside that verdict
// without changing the oracle or the findings consumed by other tools.
import type { SessionBundle } from 'civ-engine';

import { collectUnitIntervals } from './pinnedUnitsOracle';
import type { OracleViolation } from './types';

interface Span {
  warning: OracleViolation;
  label: string;
  worker: boolean;
  born: number;
  start: number;
  end: number;
  lastObservation: number;
  updates: number;
  comparisons: number;
  gains: number;
  lastChange: number;
  gap: number;
  wait: number;
}

interface Trail {
  spans: Span[];
  cursor: number;
  previous?: { tick: number; amount: number };
}

function note(span: Span): string {
  const parts = [span.label];
  if (span.comparisons) {
    const { gains, updates, lastChange, end } = span;
    parts.push(`cargo rose ${gains} ${gains === 1 ? 'time' : 'times'} in ${updates} ${updates === 1 ? 'update' : 'updates'}`);
    parts.push(`longest gap ${Math.max(span.gap, end - lastChange)} ticks`);
  } else if (span.worker) {
    parts.push('no comparable cargo updates');
  }
  if (span.wait > 0) parts.push(`peak wait ${span.wait} ticks`);
  return parts.join(' · ');
}

// One finding per unit lifetime. An ID can cross several lifetimes, and
// the report's presentation order need not agree with the tick order.
function spanAt(trail: Trail, tick: number): Span | undefined {
  while (trail.cursor < trail.spans.length && tick > trail.spans[trail.cursor]!.lastObservation) {
    trail.cursor++;
  }
  const span = trail.spans[trail.cursor];
  return span && tick >= span.start ? span : undefined;
}

function observeCargo(trail: Trail, tick: number, value: unknown): void {
  const amount = (value as { carriedAmount?: unknown } | null)?.carriedAmount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    delete trail.previous;
    return;
  }
  const span = spanAt(trail, tick);
  // The first position is our baseline. A change on the step out of
  // the box, or on the next occupant of this ID, belongs outside it.
  if (span && tick > span.start) {
    span.updates++;
    if (trail.previous && trail.previous.tick >= span.born) {
      span.comparisons++;
      if (amount > trail.previous.amount) span.gains++;
      if (amount !== trail.previous.amount) {
        span.gap = Math.max(span.gap, tick - span.lastChange);
        span.lastChange = tick;
      }
    }
  }
  trail.previous = { tick, amount };
}

function observeTraffic(span: Span, tick: number, value: unknown): void {
  const clock = value as { trafficProgressTick?: unknown; trafficAttemptTick?: unknown } | null;
  const since = clock?.trafficProgressTick;
  const attempt = clock?.trafficAttemptTick;
  // Transform writes may retain old clocks on a turn or a stop.
  // The simulation stamps a move before the tick counter advances.
  if (typeof since === 'number' && Number.isSafeInteger(since) && since >= 0 && attempt === tick - 1) {
    span.wait = Math.max(span.wait, tick - 1 - Math.max(since, span.start));
  }
}

/** Single forward pass over work and movement writes. Retain only a
 *  last load per flagged ID and fixed-size counters per warning. */
export function movementWarningNotes(
  bundle: SessionBundle,
  violations: readonly OracleViolation[],
): Map<OracleViolation, string> {
  const notes = new Map<OracleViolation, string>();
  const warnings = violations.filter(v => v.oracle === 'no-pinned-or-oscillating-units');
  if (!warnings.length) return notes;
  const lives = collectUnitIntervals(bundle);
  const trails = new Map<number, Trail>();
  // A departure closes a warning before that step. If recording stops
  // while the worker is still inside, the last step belongs to it too.
  const endTick = bundle.metadata.endTick;
  const atEnd = new Map<number, { span: Span; moves: number }>();
  for (const warning of warnings) {
    const { entity, sinceTick: start, durationTicks } = warning.details ?? {};
    if (typeof entity !== 'number' || typeof start !== 'number' || typeof durationTicks !== 'number') continue;
    const end = start + durationTicks;
    const life = lives.get(entity)?.find(l => l.from <= start && (l.to === null || l.to >= end));
    if (!life || !Number.isSafeInteger(life.owner) || !/^[a-z][a-z0-9-]*$/.test(life.unitType)) continue;
    let trail = trails.get(entity);
    if (!trail) {
      trail = { spans: [], cursor: 0 };
      trails.set(entity, trail);
    }
    const span: Span = {
      warning, label: `P${life.owner} ${life.unitType}`,
      worker: life.unitType === 'villager' || life.unitType === 'fishing-ship',
      born: life.from, start, end, lastObservation: end - 1,
      updates: 0, comparisons: 0, gains: 0, lastChange: start, gap: 0, wait: 0,
    };
    trail.spans.push(span);
    if (end === endTick && life.to === null) {
      span.lastObservation = end;
      atEnd.set(entity, { span, moves: 0 });
    }
  }
  if (!trails.size) return notes;
  for (const { spans } of trails.values()) spans.sort((a, b) => a.start - b.start);

  const reset = (id: number) => {
    const trail = trails.get(id);
    if (trail) delete trail.previous;
  };
  const close = (id: number) => {
    const tail = atEnd.get(id);
    if (tail) tail.span.lastObservation = tail.span.end - 1;
  };
  for (const [id, value] of bundle.initialSnapshot.components?.gatherer ?? []) {
    const trail = trails.get(id);
    if (trail) observeCargo(trail, bundle.metadata.startTick, value);
  }
  for (const { tick, diff } of bundle.ticks) {
    const { gatherer, unitTransform, position, unit } = diff.components ?? {};
    if (atEnd.size) {
      // The oracle counts every position set after the anchor while
      // inside the box. A final set beyond that count was the exit.
      // Reuse its count for either radius, including custom thresholds.
      for (const [id] of position?.set ?? []) {
        const tail = atEnd.get(id);
        if (!tail || tick <= tail.span.start) continue;
        tail.moves++;
        if (tick === endTick && tail.moves !== tail.span.warning.details?.movesInSpan) close(id);
      }
      if (tick === endTick) {
        diff.entities?.destroyed?.forEach(close);
        diff.entities?.created?.forEach(close);
        position?.removed?.forEach(close);
        unit?.removed?.forEach(close);
      }
    }
    diff.entities?.destroyed?.forEach(reset);
    diff.entities?.created?.forEach(reset);
    unit?.removed?.forEach(reset);
    position?.removed?.forEach(reset);
    gatherer?.removed?.forEach(reset);
    for (const [id, value] of gatherer?.set ?? []) {
      const trail = trails.get(id);
      if (trail) observeCargo(trail, tick, value);
    }
    for (const [id, value] of unitTransform?.set ?? []) {
      const trail = trails.get(id);
      const span = trail && spanAt(trail, tick);
      if (span) observeTraffic(span, tick, value);
    }
  }
  for (const { spans } of trails.values()) {
    for (const span of spans) notes.set(span.warning, note(span));
  }
  return notes;
}
