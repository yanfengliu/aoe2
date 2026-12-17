import type { SessionTickEntry } from 'civ-engine';
import { createComponentHistory } from './recordedComponents';

import {
  buildingHealthStatesCodec,
  combatStatesCodec,
  constructionStatesCodec,
  lastSeenStaticCodec,
  productionQueuesCodec,
  TIER_3_SLOTS,
  trackedVisibilitySourcesCodec,
  unitCommandsCodec,
  wildlifeStatesCodec,
} from '../simulation/bridge/bridgeStateSerialize';

// One change can publish a whole list. Reuse the unchanged rows in
// visibility, health, orders, queues and remembered scenery.
const sharedSlots = [
  TIER_3_SLOTS.visibility,
  combatStatesCodec.slot,
  constructionStatesCodec.slot,
  buildingHealthStatesCodec.slot,
  wildlifeStatesCodec.slot,
  unitCommandsCodec.slot,
  productionQueuesCodec.slot,
  trackedVisibilitySourcesCodec.slot,
  lastSeenStaticCodec.slot,
];

// SessionRecorder hands the sink its own JSON clone. Only replace parts of
// that new value. Never change the older entry, which may also be queued for
// IndexedDB. The positions and key order must agree even for equal values so
// exporting the recording still produces the same JSON.
function retain(next: unknown, previous: unknown): unknown {
  if (!next || !previous || typeof next !== 'object' || typeof previous !== 'object') return next;
  if (Array.isArray(next)) {
    if (!Array.isArray(previous)) return next;
    let identical = next.length === previous.length;
    for (let i = 0; i < next.length; i++) {
      if (typeof next[i] === 'object') next[i] = retain(next[i], previous[i]);
      if (!Object.is(next[i], previous[i])) identical = false;
    }
    return identical ? previous : next;
  }
  if (Array.isArray(previous)) return next;
  const current = next as Record<string, unknown>;
  const prior = previous as Record<string, unknown>;
  const keys = Object.keys(current);
  const oldKeys = Object.keys(prior);
  let identical = keys.length === oldKeys.length;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (key !== oldKeys[i]) return next;
    if (typeof current[key] === 'object') current[key] = retain(current[key], prior[key]);
    if (!Object.is(current[key], prior[key])) identical = false;
  }
  return identical ? previous : next;
}

/** One bounded cache per recording. Both sinks still serialize ordinary JSON. */
export function createRecordedRows(): (entry: SessionTickEntry) => void {
  const last = new Map<string, unknown>();
  const work = createComponentHistory('gatherer');
  const movement = createComponentHistory('unitTransform');
  return ({ diff }) => {
    work(diff.components?.gatherer);
    movement(diff.components?.unitTransform);
    const slots = diff.state.set;
    for (const slot of sharedSlots) {
      if (!Object.hasOwn(slots, slot)) continue;
      slots[slot] = retain(slots[slot], last.get(slot));
      last.set(slot, slots[slot]);
    }
  };
}

type Diff = SessionTickEntry['diff'];

// Opening a session checks every diff.tick against the containing row.
// Keep that check cheap even for hour-long matches. Copy each section once
// on demand, in the original key order, including unknown fields in imports.
function privateDiff(source: Diff): Diff {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return structuredClone(source);
  const copy = {} as Diff;
  for (const key of Object.keys(source)) {
    if (key === 'tick' && typeof source.tick === 'number') {
      copy.tick = source.tick;
      continue;
    }
    let initialized = false;
    let value: unknown;
    Object.defineProperty(copy, key, {
      enumerable: true,
      configurable: true,
      get() {
        if (!initialized) {
          value = structuredClone(Reflect.get(source, key));
          initialized = true;
        }
        return value;
      },
      set(replacement) {
        value = replacement;
        initialized = true;
      },
    });
  }
  return copy;
}

// The file inspector compares a diff once, in a single tick. Return a
// fresh view so the bundle never keeps all the expanded states alive.
// Preserve the original header and the same isolation as a writable view.
export function traceRecordedTick(entry: SessionTickEntry): SessionTickEntry {
  return {
    ...entry,
    get diff() { return privateDiff(entry.diff); },
  };
}

/**
 * MemorySink returns a shallow slice. Give each reader a private, writable
 * diff on first inspection. Timeline and playback read tick numbers and
 * events without expanding all the historical states. File export goes
 * directly through the private sink, one chunk at a time.
 */
export function inspectRecordedTick(entry: SessionTickEntry): SessionTickEntry {
  let copy: SessionTickEntry['diff'];
  let initialized = false;
  return {
    ...entry,
    get diff() {
      if (!initialized) {
        copy = privateDiff(entry.diff);
        initialized = true;
      }
      return copy;
    },
    set diff(value) {
      copy = value;
      initialized = true;
    },
  };
}
