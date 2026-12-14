# Review 171: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/outlines142.patch` has SHA-256 `7d137ddcd86df366f872a03202666c5d3a440d66dff814ef1500e710ced2e7ec`.

## Reviewers and coverage

Codex review_whole checked whether changing position, facing, life state and animation affect the renderer cache, and reviewed validation, projected shadows, replay isolation and tests.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 171, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all five files and manifest SHA-256 `ce3b6c0dd01974e986a256005bf4927c54529a2941d27f1c35230c1c7dfc4df9`. Comparing pre142 with those files reproduced patch SHA-256 `7d137ddcd86df366f872a03202666c5d3a440d66dff814ef1500e710ced2e7ec`.

**F96, medium.** `src/rendering/voxel/aoeVoxelEntityPrep.ts:163–172,293–305` retains the caller's mutable view. At `tests/rendering/aoePresentationWork.test.ts:89`, assign `stop.wildlifeAlive = false` and pass `stop` again. Heading is unchanged, and both sides of the comparison now point to the same object. The newly cached boar keeps upright slabs, shadow and height while `WorldModels.ts:312` displays the carcass. `aoeVoxelAdapter.ts:229–231` also returns the prior live hit. The regular store replaces views, but adapter callers can reuse a mutable view. Keep independent comparison values on cache insertion, including nested cues, and verify the fall and same-heading movement through model and hit state.

Fresh pose histories, signed heading comparison, resets, legacy recipe handling and validation check out for replacement views. The group guard restores all eight pinned states. The supplied logs show 1,478 unit and 29 browser passes. All ten capture pairs match byte for byte. Static review only, with no tests or benchmarks run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F96 | In-place mutations of the supplied mobile view can fool the identity shortcut and leave old shapes and hit data. | Accepted. | Keep an independent comparison snapshot. Reproduce movement, a fall and nested updates through the adapter. |

## Verification

Three failing tests reproduced the prior work. Passed 151 targeted tests and 29 browser cases. A broader run exposed a changed deck shadow on two fallback ships, unrelated to this cache. Restricted the grouped optimization. All 93 unit types in eight poses matched the old recipe pin. Reran 1,478 tests and 29 browser cases. Matched ten game views with zero changed pixels. The reviewer identified an untested mutable input.

## Round outcome

Changes requested for F96.
