# Review 179: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/wheels148.patch` has SHA-256 `74182d21c7e40654f6ae2fc933a2fdbb64b8f0d56dce5925ddc45b2958bb636c`.

## Reviewers and coverage

Codex review_whole checked all three axle pairs, yaw, travel, grounding, material, cue and picking coverage, motion, budget, performance and verification.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 179, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 22 files and manifest SHA-256 `ee5ee8a0651a63d33a9afa921eec17ad3b351d793dcbf7873e1097f446b33238`. Comparing pre148 with those files reproduced patch SHA-256 `74182d21c7e40654f6ae2fc933a2fdbb64b8f0d56dce5925ddc45b2958bb636c`.

**F98 — The high wheel pair lacks the visible axle required by §14.5.** `scripts/foundry/axles.mjs:88–94` groups only the two wheel meshes. No indexed triangle in highAxle crosses the center plane. The hubs stop at |X| = 0.63291 and the chassis reaches only 0.610 near them at all three tier scales. Each side has a visible gap. The full pair’s box spans the empty center, so `tests/rendering/foundryAssets.test.ts:47` passes. Include the connecting mesh in the high pair and check indexed coverage along the axle in all three models.

The phase ratios, wrap, zero-distance hold, yaw, scale compensation, rigid cues and hit ranges otherwise look consistent. Only seven bodies changed and three axle models were added. Each assembly is within 5,404 triangles. Static review included the three supplied comparisons and travel sample. Supplied logs show 913 focused and 67 browser passes, 60 matching bake entries and stable paired rates. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F98 | The large wheel pair lacks a visible connection between the two hubs. | Accepted. | Give the pair its own connecting geometry and test actual indexed surfaces across all three pairs, including both sides of each axle. |

## Verification

The 14 wheel tests failed before implementation and passed after assembly. Updated a separate grounding check to measure the assembled vehicle. 913 tests, 67 browser cases, TypeScript, lint and 60 repeat build checks passed. 29 pairs included six identical controls and non-vehicle models were unchanged. Village performance measured 59–59.2 FPS on either side. 60 FPS in both close comparisons.

## Round outcome

Changes requested for F98.
