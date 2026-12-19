// Playtest LLM model pin alignment (design/spec-final.md §15.7).
//
// §15.7 mandates one pinned model across every playtest harness call
// (tactical, strategy, and conformance findings) and requires updating all
// call sites and DEFAULT_LLM_COST_TABLE together on any wholesale swap.
// This test reads the pinned model ID directly from design/spec-final.md §15.7
// and verifies scripts/playtest-llm.mjs, scripts/playtest-findings.mjs, and
// DEFAULT_LLM_COST_TABLE stay aligned with it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LLM_COST_TABLE } from '../../src/game/playtest/types.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function readSpecPinnedModel(): string {
  const spec = readFileSync(join(ROOT, 'design/spec-final.md'), 'utf8');
  const sectionStart = spec.indexOf('### 15.7 ');
  expect(sectionStart, 'design/spec-final.md must contain §15.7').toBeGreaterThan(-1);
  const nextSection = spec.indexOf('\n### ', sectionStart + 1);
  const section = nextSection === -1 ? spec.slice(sectionStart) : spec.slice(sectionStart, nextSection);
  const match = /\*\*Current model:\s*`([^`]+)`/.exec(section);
  expect(match, 'design/spec-final.md §15.7 must declare **Current model: `<id>`').not.toBeNull();
  return match![1];
}

describe('playtest LLM model pin stays aligned with design/spec-final.md §15.7', () => {
  it('keeps playtest-llm strategy/tactical defaults, playtest-findings default, and cost table aligned', () => {
    const pinnedModel = readSpecPinnedModel();
    expect(pinnedModel.length).toBeGreaterThan(0);

    const playtestLlm = readFileSync(join(ROOT, 'scripts/playtest-llm.mjs'), 'utf8');
    const strategyMatch = /\bstrategyModel:\s*'([^']+)'/.exec(playtestLlm);
    const tacticalMatch = /\btacticalModel:\s*'([^']+)'/.exec(playtestLlm);
    expect(strategyMatch, 'scripts/playtest-llm.mjs must set strategyModel').not.toBeNull();
    expect(tacticalMatch, 'scripts/playtest-llm.mjs must set tacticalModel').not.toBeNull();
    expect(strategyMatch![1], 'playtest-llm strategyModel drifted from §15.7 pin').toBe(pinnedModel);
    expect(tacticalMatch![1], 'playtest-llm tacticalModel drifted from §15.7 pin').toBe(pinnedModel);

    const playtestFindings = readFileSync(join(ROOT, 'scripts/playtest-findings.mjs'), 'utf8');
    const findingsMatch = /const args\s*=\s*\{[^}]*\bmodel:\s*'([^']+)'/.exec(playtestFindings);
    expect(findingsMatch, 'scripts/playtest-findings.mjs parseArgs must set default model').not.toBeNull();
    expect(findingsMatch![1], 'playtest-findings default model drifted from §15.7 pin').toBe(pinnedModel);

    const costRow = DEFAULT_LLM_COST_TABLE[pinnedModel];
    expect(costRow, `DEFAULT_LLM_COST_TABLE is missing pricing entry for ${pinnedModel}`).toBeDefined();
    expect(costRow.inputUsdPerMTok).toBeGreaterThan(0);
    expect(costRow.outputUsdPerMTok).toBeGreaterThan(0);
  });
});
