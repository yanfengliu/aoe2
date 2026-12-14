// Scenario seed -> factory dispatch. The table itself lives in
// ./scenarioRegistry.ts; this file is the lookup and its fallback.

import type { PrototypeScenario } from '../prototypeScenario';
import { createDefaultMap } from '../mapGeneration/defaultMap';
import { SCENARIO_FACTORIES, SCRIPTED_MAP_FACTORIES } from './scenarioRegistry';

// Look up `seed` in the table; falls back to `createDefaultMap` for
// unrecognized seeds (matches the pre-extraction behavior — the original
// if-chain ended with the same fallback). The DEFAULT_SEED short-circuit
// stays in the parent file because it shouldn't even hit the lookup.
export function dispatchScenario(seed: string, playerCount = 2): PrototypeScenario {
  const factory = SCENARIO_FACTORIES.get(seed);
  if (!factory) return createDefaultMap(seed, playerCount);
  // The setup roster includes scripted maps as well as Standard. A fixed
  // fixture can share a map's factory, but keeps its own layout and arity.
  const script = SCRIPTED_MAP_FACTORIES.get(seed);
  return script && factory === script ? script(seed, playerCount) : factory(seed);
}
