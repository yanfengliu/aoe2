# Review 72: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/natural52.patch` has SHA-256 `519408b374e3fc75c4fab13bf54bcb5d3a00dc1462365d55fb75283dd6a69f27`.

## Reviewers and coverage

Codex review_whole checked the removal of the second presentation across the renderer, inputs, UI, tests, tools and current plans. It verified 91 paths and the patch against the preserved originals.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 72, R10. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. The patch and manifest hashes matched. All 91 entries verified, including 14 deletions. Comparing against pre52 reproduced SHA-256 `519408b374e3fc75c4fab13bf54bcb5d3a00dc1462365d55fb75283dd6a69f27`.

**F75. The full suite still expects a removed profiling root.** `scripts/framePhases.mjs:47` requires two terrain functions. After removing groundDraft only detailParts remains at `src/rendering/voxel/aoeVoxelTerrainFrame.ts:84`. The count pinned in `tests/scripts/framePhases.test.ts:86–91` will fail. The same table at line 41 also misses the earlier fourth sight argument in `src/rendering/displayedPositionSmoother.ts:317`, losing that profiling phase and failing the nonempty check at test line 71. Update both patterns and the explicit multiple-root list.

**F76. Live guidance contradicts the single presentation and the fog checks.** `README.md:36` still advertises the ink style. `design/spec-final.md:2170` specifies 0.6 of linear light. Both branches of `aoeDeGroundShader.ts:142,258` convert an encoded 0.6 into about 0.325 linear, consistent with the browser test for roughly half the displayed luminance. Correct the description while preserving the shader. `design/roadmap.md:99` still directs edits to the removed terrainCells function.

I found no material runtime regression in the inspected menu and preference removal, remaining terrain tiers, fog and wakes, bridge rollback or device recovery. Supplied logs show 799 renderer and 36 browser checks passing. Reversed, identical and unlit shader variants each failed the relevant assertion. Static review only, without running gates or changing the checkout.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F75 | The frame profiler cannot find the smoother and expects a removed ground phase. | Accepted. The sample labels can be wrong even when the game renders correctly. | Use the current signature and require one terrain root. |
| F76 | Guidance still describes the removed path and misstates fog brightness. | Accepted. The shader maps the encoded level into linear light. | Update active documentation and nearby comments. Keep the tested shader. |

## Verification

The rendering suite passed all 799 tests. All 36 focused browser checks passed. Comparing seven gameplay views found no changed pixels. A browser with a previously saved preference matched the opening and menu of a fresh profile byte for byte. Three isolated shader mutations failed on relative cost, missing pixels or missing ground. The profiler suite reproduced two failures.

## Round outcome

Changes requested. Recheck the two corrections.
