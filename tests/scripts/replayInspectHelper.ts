import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format } from 'node:util';
import { expect } from 'vitest';

import { runReplayInspect } from '../../scripts/replay-inspect-lib.mjs';
import { writeBundleFile } from '../../src/game/playtest/bundleIo';
import type { ReplayBundle } from '../../src/game/replay/ReplayController';

// Run the CLI in-process, as in playtestSelfImproveScript, to avoid recompiling
// every game module for each case. Exercise the real stream reader and engine.
export function inspect(recording: ReplayBundle, ...args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'aoe2-inspect-'));
  const path = join(dir, 'replay.json');
  try {
    writeBundleFile(path, recording);
    const before = readFileSync(path);
    const lines: string[] = [];
    const print = (...parts: unknown[]) => { lines.push(format(...parts)); };
    const status = runReplayInspect([path, ...args], { ...console, log: print, error: print });
    expect(readFileSync(path).equals(before)).toBe(true);
    return { status, text: lines.join('\n'), path };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
