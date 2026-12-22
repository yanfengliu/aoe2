#!/usr/bin/env node
// LLM-agent playtest runner. Builds the bundle, serves via vite preview,
// boots Playwright Chromium, runs the LlmAgent's decide loop, writes
// bundle + envelope + trace + screenshots.
//
// Run via `tsx scripts/playtest-llm.mjs` (set up by `npm run playtest:llm`).
//
// CLI:
//   --seed <s>                   default 'aoe2-prototype'
//   --max-ticks <n>              default 5000
//   --out <path>                 default output/playtests-llm/run
//   --decision-interval <ticks>  default 250
//   --strategy-every <decisions> default 10
//   --owners <csv>               default '1' — the LLM plays the HUMAN
//                                slot (player 1) so the in-game AI on
//                                player 2 is a real opponent. (disableAi=1
//                                is rejected by createApp — the human has
//                                no AI to disable — so P2's AI stays live.)
//   --cost-budget <usd>          default 5.0
//   --provider <claude-code|api> default 'claude-code' if `claude` CLI on
//                                PATH, else 'api' if ANTHROPIC_API_KEY
//                                set. Explicit value overrides detection.
//   --use-dev-server             dev mode (vite); default uses vite preview
//   --no-screenshot              disable screenshot capture (token-only mode)
//   --screenshot-every <ticks>   checkpoint screenshot cadence
//                                (default 1000; 0 disables; use multiples of
//                                --decision-interval so captures land)
//   --omniscient                 cheat-mode snapshot (Phase-6.B)
//
// Conformance capture (objective metrics + AoE2 gap critique) is a
// separate post-hoc step: `npm run playtest:findings -- <out-prefix>`.

import { withPlaytestPage, openPlaytestServer } from './playtest-browser.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';

import {
  AnthropicProvider,
  ClaudeCodeProvider,
  RetryingProvider,
  resolveClaudeBinary,
} from '../src/game/playtest/llmProviders/index.ts';
import { LlmAgent } from '../src/game/playtest/llmAgent.ts';
import { runLlmPlaytest } from '../src/game/playtest/llmRunner.ts';
import { selectKnownIssues } from '../src/game/playtest/knownIssues.ts';
import { parsePlaytestLlmArgs, PlaytestLlmArgError } from '../src/game/playtest/playtestLlmArgs.ts';
import { writeBundleFile } from '../src/game/playtest/bundleIo.ts';
import { makePlaywrightHost } from './playtest-llm-host.mjs';

// Full-review iter-2 H8: parsing + numeric validation lives in the typed,
// unit-tested `playtestLlmArgs` module (a bare `Number('nope')` used to be NaN
// and silently disabled the budget/tick bounds). The module throws on bad
// input; keep the CLI's exit-2 contract here.
function parseArgs(argv) {
  try {
    return parsePlaytestLlmArgs(argv);
  } catch (err) {
    if (err instanceof PlaytestLlmArgError) {
      console.error(err.message);
      process.exit(2);
    }
    throw err;
  }
}

// Pick the provider. Explicit --provider wins. Otherwise:
//   - claude-code if `claude` is on PATH
//   - api if ANTHROPIC_API_KEY is set
//   - fail loud otherwise.
function selectProvider(args, signal) {
  if (args.provider === 'api') return makeApiProvider(signal);
  if (args.provider === 'claude-code') return makeClaudeCodeProvider(args, signal);

  const claudeAvailable = canSpawnClaude();
  const apiKeySet = !!process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim() !== '';

  if (claudeAvailable) return makeClaudeCodeProvider(args, signal);
  if (apiKeySet) return makeApiProvider(signal);

  console.error(
    "playtest-llm: no LLM provider available. Install Claude Code (`claude` on PATH) "
      + "or set ANTHROPIC_API_KEY for the API provider.",
  );
  process.exit(2);
}

function makeClaudeCodeProvider(args, signal) {
  // Defense-in-depth (Codex impl-2 M3): even on explicit --provider=
  // claude-code, refuse early if the binary isn't actually spawnable
  // (e.g., Windows .cmd-only install). Without this, the first real
  // call falls through resolveClaudeBinary's null path and produces
  // an opaque spawn error after the multi-minute build + browser boot.
  if (!canSpawnClaude()) {
    console.error(
      'playtest-llm: --provider=claude-code requested, but `claude` is not spawnable from '
        + 'this Node process. On Windows, the .exe shim must be on PATH (npm-global '
        + '`.cmd` shims alone are insufficient because Node 22 rejects them via '
        + 'CVE-2024-27980 mitigation).',
    );
    process.exit(2);
  }
  console.log('[playtest-llm] provider: claude-code (subscription auth via `claude` CLI)');
  // Per-call cost shape: claude-code sessions carry ~15K-token
  // cache_creation prelude per spawned process. All playtest calls run
  // on claude-fable-5 again (2026-06-12 ban lifted 2026-07-10 — owner
  // directive: always the most advanced model; fall back to the latest
  // Opus only while Fable is unavailable, per spec §15.7). The
  // subscription per-call cost is prelude-DOMINATED, not
  // per-token-dominated, so the Fable/Opus rate gap is immaterial:
  // campaign-3 observed ~$0.61/decision on Fable vs ~$0.67 on Opus.
  // Strategy (every Kth decision, default K=10) is similar.
  const tacticalCost = 0.65; // claude-fable-5, campaign-3 observed (prelude-dominated)
  const strategyCost = 0.65; // claude-fable-5 (same model, longer output)
  const blendedCost = tacticalCost + strategyCost / args.strategyEvery;
  const expectedDecisions = Math.floor(args.costBudget / blendedCost);
  console.log(
    `[playtest-llm] cost note: each claude-code call adds ~$${tacticalCost.toFixed(2)} (claude-fable-5; strategy refresh every `
      + `${args.strategyEvery}th decision) in notional API equivalent. With --cost-budget=$${args.costBudget.toFixed(2)} `
      + `expect roughly ${expectedDecisions} tactical decisions before the rolling-cost gate trips.`,
  );
  return new ClaudeCodeProvider({ signal });
}

function makeApiProvider(signal) {
  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY.trim() === '') {
    console.error('playtest-llm: --provider=api requires ANTHROPIC_API_KEY env var.');
    process.exit(2);
  }
  console.log('[playtest-llm] provider: api (Anthropic SDK with API key)');
  return new AnthropicProvider({ signal });
}

// Detect whether the claude-code provider can actually spawn `claude`
// from this Node process. Per Codex impl-1 MED 3, the runner cannot
// rely on `claude --version` succeeding (which works via .cmd shims +
// shell:true), because the provider spawns the .exe directly with
// shell:false. We delegate to resolveClaudeBinary which returns null
// on Windows when no .exe is found.
function canSpawnClaude() {
  const resolved = resolveClaudeBinary('claude');
  if (resolved === null) return false;
  try {
    const r = spawnSync(resolved, ['--version'], {
      stdio: 'pipe',
      shell: false, windowsHide: true,
      timeout: 5000,
    });
    return r.status === 0;
  } catch {
    return false;
  }
}

const useShell = process.platform === 'win32';
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
async function prepare(useDev) {
  const task = useDev ? 'predev' : 'build';
  console.log(`[playtest-llm] running npm run ${task}…`);
  await new Promise((resolve, reject) => {
    const child = spawn(npmBin, ['run', task], {
      stdio: 'inherit', shell: useShell, windowsHide: true,
    });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error(`${task} exit ${code}`)));
  });
}

async function main() {
  const args = parseArgs(process.argv);

  // Validate episodic-memory input BEFORE any server/browser startup so a
  // bad ledger path cannot leak a Vite preview or Chromium process.
  let knownIssues;
  if (args.knownFindings) {
    try {
      const ledger = JSON.parse(readFileSync(args.knownFindings, 'utf8'));
      knownIssues = selectKnownIssues(ledger);
      console.log(`[playtest-llm] known issues from ${args.knownFindings}: ${knownIssues.length}`);
    } catch (error) {
      console.error(`playtest-llm: failed to read --known-findings ledger: ${error?.message ?? error}`);
      process.exit(2);
    }
  }
  console.log('[playtest-llm] args:', args);

  // Provider selection runs FIRST so an unconfigured environment fails
  // loud before we go through the multi-minute build + browser-launch.
  // provider-error-retry: wrap in RetryingProvider so a transient
  // `claude exit 1` / timeout / spawn blip retries with backoff in place
  // instead of killing the run; only on exhaustion does the runner stop
  // with stopReason=providerError (the game stays scored).
  const controller = new AbortController();
  const { signal } = controller;
  const provider = new RetryingProvider(selectProvider(args, signal), {
    maxRetries: 2,
    backoffMs: 3000,
  });

  const stop = (name, code) => () => {
    if (signal.aborted) return;
    process.exitCode = code;
    controller.abort(new Error(`Playtest interrupted by ${name}`));
  };
  const interrupt = stop('SIGINT', 130);
  const terminate = stop('SIGTERM', 143);
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  try {
    await prepare(args.useDevServer);
    await withPlaytestPage({
      signal,
      open: () => openPlaytestServer(args.useDevServer),
      launch: () => chromium.launch({ headless: true, handleSIGINT: false, handleSIGTERM: false }),
    }, play);
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
  }

  async function play(page, url) {
    const ownerCsv = args.owners.join(',');
    await page.goto(
      `${url}/?seed=${encodeURIComponent(args.seed)}&disableAi=${ownerCsv}${args.civ ? `&civ=${encodeURIComponent(args.civ)}` : ''}`,
    );

    const agent = new LlmAgent({
      provider,
      ownerId: args.owners[0],
      strategyModel: 'claude-fable-5',
      tacticalModel: 'claude-fable-5',
      strategyEveryNDecisions: args.strategyEvery,
      maxOutputTokensTactical: 1024,
      maxOutputTokensStrategy: 2048,
      costBudgetUsd: args.costBudget,
      maxImageBytes: 1_048_576,
      historyWindow: 5,
      ...(knownIssues && knownIssues.length > 0 ? { knownIssues } : {}),
    });

    const host = await makePlaywrightHost(page, { omniscient: args.omniscient, ownerId: args.owners[0] });

    // Stream trace as we go so a crash mid-run still leaves partial data.
    const traceFilePath = `${args.out}.llm-trace.jsonl`;
    mkdirSync(dirname(traceFilePath), { recursive: true });
    if (existsSync(traceFilePath)) writeFileSync(traceFilePath, ''); // truncate

    // Checkpoint ticks: every --screenshot-every ticks up to maxTicks
    // (option C — captures are for a reader of the run and for
    // playtest:findings; no baseline diffing, because a non-deterministic
    // player has no "correct" reference image).
    const screenshotCheckpointTicks = [];
    if (args.screenshotEvery > 0) {
      for (let t = args.screenshotEvery; t <= args.maxTicks; t += args.screenshotEvery) {
        screenshotCheckpointTicks.push(t);
      }
    }

    const result = await runLlmPlaytest({
      host,
      agent,
      config: {
        ownerId: args.owners[0],
        maxTicks: args.maxTicks,
        decisionIntervalTicks: args.decisionInterval,
        screenshotEnabled: !args.noScreenshot,
        screenshotCheckpointTicks,
        onDecision: (entry) => {
          // Drop heavy fields from streamed trace; the runner returns the
          // full structure separately if needed. Keep this row to ~1 KB.
          const slim = {
            decisionIndex: entry.decisionIndex,
            tickBefore: entry.tickBefore,
            tickAfter: entry.tickAfter,
            thought: entry.decision.thought.slice(0, 500),
            commands: entry.decision.commands.map((c) => ({ type: c.type })),
            costUsd: entry.decision.costUsd,
            stopReason: entry.decision.stopReason,
            dispatchEvents: entry.dispatchEvents,
          };
          writeFileSync(traceFilePath, JSON.stringify(slim) + '\n', { flag: 'a' });
        },
      },
    });

    signal.throwIfAborted();
    // Stamp seed + maxTicks on the envelope, so a saved envelope names
    // its match. The runner doesn't know these values; only the script does.
    result.envelope.seed = args.seed;
    result.envelope.maxTicks = args.maxTicks;

    // Persist checkpoint screenshots for a reader of the run
    // (${out}-screenshots/<tick>.png). Option C (2026-06-10): no
    // baseline comparison — see design/spec-final.md §15.7.
    if (result.checkpointScreenshots.length > 0) {
      const screenshotsDir = `${args.out}-screenshots`;
      mkdirSync(screenshotsDir, { recursive: true });
      for (const entry of result.checkpointScreenshots) {
        writeFileSync(`${screenshotsDir}/${entry.tick}.png`, entry.pngBytes);
      }
      console.log(
        `[playtest-llm] checkpoint screenshots: ${result.checkpointScreenshots.length} saved to ${screenshotsDir}`,
      );
    }

    // Conformance capture is a decoupled post-hoc pass (2026-06-13):
    // run `npm run playtest:findings -- ${args.out}` after this to get
    // objective metrics + an AoE2 conformance critique. It replaces the
    // removed "looked-fun" observation oracle, works on any saved run,
    // and can be re-run for free with an improved probe.

    // Streamed, compact, still ordinary JSON — the same writer `playtest.mjs`
    // uses. Stringifying the bundle in one call cannot write a full-length run:
    // the whole document would be a single string, and V8 caps a string at
    // 536,870,888 chars, so it threw `RangeError: Invalid string length` AFTER
    // the model spend that produced the run. Read it back with
    // `readBundleFile` — reading the file into one string hits the same cap.
    writeBundleFile(`${args.out}.json`, result.bundle);
    writeFileSync(`${args.out}.envelope.json`, JSON.stringify(result.envelope, null, 2));
    console.log(
      `[playtest-llm] done: ${result.envelope.decisionsRun} decisions / ${result.envelope.ticksRun} ticks / cost $${result.envelope.totalCostUsd.toFixed(4)} / stopReason=${result.envelope.stopReason}`,
    );
    if (result.envelope.errorMessage) {
      console.log(`[playtest-llm]   errorMessage: ${result.envelope.errorMessage}`);
    }
  }
}

main().catch((err) => {
  console.error('[playtest-llm] fatal:', err);
  process.exitCode ||= 1;
});
