# Review 129: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/guild101.patch` has SHA-256 `e68471c6f276306e4554212e813b6ef3b79c64b7f2cb52d8df91bb140095fd00`.

## Reviewers and coverage

Codex review_whole checked the new civic geometry, regional fit, colors across models, generated packs, selection and performance.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 129, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 39 paths in manifest SHA-256 `5ccacb3889e816240b8d261bd3197b4f1839b6eaf804dc5fd4e5134cdc240f8b`. Comparison with pre101 including WebP hashes reproduced patch SHA-256 `e68471c6f276306e4554212e813b6ef3b79c64b7f2cb52d8df91bb140095fd00`.

**F93.** `scripts/foundry/joinery.mjs:99` switches the shared roof to neutral slate. In `scripts/foundry/landscape.mjs:79` this removes the ram's only team marking. The baked mesh went from 80 dyed vertices to zero of 1,734. The shader reads that mask in `src/rendering/foundry/material.ts:33`, and the tier-one model gets no separate standard (`modelShape.ts:66–69`). Opposing uncovered base rams look identical. In `public/scenes/team-2.webp`, row 2 column 4 was red over the roof and is now blank. The portrait generator checks only the whole sheet. Restore a visible team marking on the shared ram model, retain neutral civic roofs and check P1/P2 differentiation on the base ram and its portrait.

The affected packs retained all 116 IDs. The town and keep fit the triangle limit at 11,524 and 11,172. Reviewed roof, opening, flag and prop generation, the hall and castle captures and all eight hall colors. All 43 repeat-bake hashes matched. Supplied logs show 131 focused and 61 browser passes and a successful build with a 4,405 kB settlements warning. Static review only. I ran no tests or builds.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F93 | Neutral roofing also removed the only color cue on a mobile unit and its portrait. | Accepted. Base units need visible ownership. | Add dyed cloth independent of roofing and test team visibility. |

## Verification

The offline bake repeated across all 43 hashes. All 131 focused checks and 61 browser cases passed. Fifteen real views include a tree control with 378 one-level pixel differences in the translucent top strip.

## Round outcome

Changes requested for F93.
