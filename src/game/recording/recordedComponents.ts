import type { SessionTickEntry } from 'civ-engine';

type Column = SessionTickEntry['diff']['components'][string];
type Kind = 'gatherer' | 'unitTransform';
type Fields = Record<string, unknown>;

interface Template {
  id: number;
  original: Fields;
  keys: string[];
  numbers: string[];
}

// Most workers only advance the timer between swings. A moving unit can
// change several coordinates and clocks together. Share the remaining
// fields only if their order and all their values agree.
function describe(id: number, original: Fields, kind: Kind): Template {
  const keys = Object.keys(original);
  const numbers = keys.filter(key => typeof original[key] === 'number'
    && (kind === 'unitTransform' || key === 'gatherProgressTicks'));
  return { id, original, keys, numbers };
}

function matches(base: Template, value: Fields): boolean {
  const keys = Object.keys(value);
  if (keys.length !== base.keys.length) return false;
  let n = 0;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (key !== base.keys[i]) return false;
    if (base.numbers[n] === key) {
      if (typeof value[key] !== 'number') return false;
      n++;
    } else if (!Object.is(value[key], base.original[key])) {
      return false;
    }
  }
  return true;
}

// Keep the closure independent of the original table. Only the private
// history uses this getter. IndexedDB, exported JSON and inspected ticks
// receive ordinary [id, object] pairs with the original property order.
function expand(rows: Template[], numbers: Float64Array): () => Column['set'] {
  return () => {
    let next = 0;
    return rows.map(({ id, original, numbers: keys }) => {
      const fields = { ...original };
      for (const key of keys) fields[key] = numbers[next++]!;
      return [id, fields];
    });
  };
}

function fields(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** One cache per component per recording. Only the most recent eligible
 * table is indexed. Every reuse still checks the full row and its ID. */
export function createComponentHistory(kind: Kind): (column: Column | undefined) => void {
  let previous = new Map<number, Template>();
  return column => {
    const entries = column?.set;
    // Leave small updates and unfamiliar file input on the ordinary path.
    if (!column || !Array.isArray(entries) || entries.length < 8) return;
    const index = new Map<number, Template>();
    const rows: Template[] = [];
    const values: number[] = [];
    let shared = 0;
    for (const pair of entries) {
      if (!Array.isArray(pair) || pair.length !== 2) return;
      const [id, value] = pair;
      if (typeof id !== 'number' || !fields(value)) return;
      const old = previous.get(id);
      const base = old && Object.is(id, old.id) && matches(old, value) ? old : describe(id, value, kind);
      if (base === old) shared++;
      index.set(id, base);
      rows.push(base);
      for (const key of base.numbers) values.push(value[key] as number);
    }
    previous = index;
    // A new wave of orders can change most tasks. Keep that tick as-is.
    if (shared * 2 < rows.length) return;
    Object.defineProperty(column, 'set', {
      get: expand(rows, new Float64Array(values)), enumerable: true, configurable: true,
    });
  };
}
