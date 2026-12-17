#!/usr/bin/env node
// Replay a recorded game or playtest with the engine's SessionReplayer
// and inspect the ACTUAL per-owner ground-truth state at sampled ticks.
// This aoe2 script wraps the engine replayer to inspect "what really happened" — it
// verifies conformance findings against the real recorded run instead of
// trusting the agent's (possibly mistaken) trace narration or a synthetic
// repro. Resources, villager tasks, units, and buildings come straight
// from getEconomyState() (not fog-filtered).
//
//   tsx scripts/replay-inspect.mjs <bundle.json> [--verify] [--trace] [--game-length ticks] [--ticks 0,500,900,...] [--detail tick [owner]]
//
// --verify runs the engine selfCheck, returning 1 for divergence or incomplete
// evidence. --trace includes verification and compares every published diff,
// including redundant writes. Use --ticks or --detail to inspect individual ticks.
//
// For a timed playtest, pass the original --game-length from the harness.
// A recording can stop early, so its duration cannot supply this value.
//
// Example (was the agent's wood flat because gather is broken, or because
// its villagers were being killed?):
//   npm run replay:inspect -- output/playtests-llm/campaign-4.json

import process from 'node:process';
import { runReplayInspect } from './replay-inspect-lib.mjs';

process.exitCode = runReplayInspect(process.argv.slice(2));
