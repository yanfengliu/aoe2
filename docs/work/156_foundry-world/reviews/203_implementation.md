# Review 203: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/ground169.patch` has SHA-256 `d688745d1443a4c5ca827b3e777adb1bfac0a3b32b9c4906caad0c3cdbe1887d`.

## Reviewers and coverage

Codex review_whole checked both renderers, surface and mip sampling, terrain visibility, tests and shader cost.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 203, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, nine files and manifest SHA-256 `6a48f4f777754460199e71ed1776f2900820e8e247602889bfdf922d33a5465d`. Comparing pre169 with the working files reproduced patch SHA-256 `d688745d1443a4c5ca827b3e777adb1bfac0a3b32b9c4906caad0c3cdbe1887d`.

**F103 — The CPU path exceeds the one-detail-sample limit on vertical faces.** `design/spec-final.md:2186` requires one detail sample per explored pixel. In `aoeDeGroundShader.ts:385`, `deGround` samples `deDetail` at line 174. For vertical fragments line 390 then calls `deBank`, reading the array again via `deSurface` at lines 363 and 94. This extra gradient fetch also runs on entirely unknown sides. The final fog multiplier still keeps them black. Select the bank layer, UV and mip before the sole software lookup inside the known-cell loop, using filtered surface colour at the lip. Extend `tests/rendering/aoeDeGround.test.ts:168–178` to cover shared helper calls after the conditional, currently outside its count.

The extracted noise helpers match their originals apart from exports. The supplied views show improved soil layering. Logs show 143 unit and 31 browser passes. Paired rates do not isolate a software view dominated by the edge. Static review only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F103 | The CPU path sampled detail twice on each vertical face and requested cutaway detail even for unexplored cells. | Confirmed. Preserve the one-sample rule. | Choose the section layer inside the existing visibility check and cover the shared shader in the budget test. |

## Verification

The new texture and edge cases failed with the old ground. All 143 unit cases and 31 browser checks passed after the change. Matched views localized the terrain changes to the cut, with minor translucent HUD variation. Those checks missed the extra lookup.

## Round outcome

Changes requested. See round 204.
