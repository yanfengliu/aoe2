# Review 24: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/fog15b.patch` has SHA-256 `6db19b64dd324a8004f6186d411beabcbd4656b71fec3d271cd730df8f9c1100`.

## Reviewers and coverage

Codex review_whole rechecked the three corrections to lighting and recovery.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Approved.** All three fog15 findings are resolved in the inspected code. Verified base `73bb02632cd257be3f8cf084bdfb46e630952472`, `fog15b.patch` SHA-256 `6db19b64dd324a8004f6186d411beabcbd4656b71fec3d271cd730df8f9c1100` and all 17 resulting file blob IDs.

1. **Paused restoration.** The adapter records the active shadow mode with the model frame at `aoeVoxelAdapter.ts:201`. `AoeVoxelWorldRenderer.ts:248` compares this with restored sunlight. `AoeVoxelGameView.ts:136` forwards that mismatch to `AoeVoxelPresentationCoordinator.ts:189–196`, forcing a fresh snapshot even at a fixed tick. `tests/rendering/AoeVoxelWorldRendererGroundTier.test.ts:84–111` checks fallback patches and exactly one refresh per transition from hardware to SwiftShader and back.
2. **Contact diagnostics.** `GroundContacts.ts:38–63` resets its count on each rebuild and increments it once per written instance. `WorldModels.ts:349` uses that count for matrix writes. `tests/rendering/sunShadows.test.ts:73–93` checks reuse, disabling, re-enabling and zero totals after clearing.
3. **Sparse sight.** `aoeVoxelTerrainFrame.ts:177–189` checks visible indices against the saved sight list before reusing Natural shading. `tests/rendering/aoeVoxelFogCache.test.ts:67–77` verifies the single-water-row case as missing neighbours enter and leave sight.

**Limits.** Static recheck of these three changes and their regression tests only. No independent test runs, builds, browser or GPU checks, or checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

All 29 focused checks passed, including the one-refresh round trip from hardware to software and back on a paused scene. TypeScript passed. The subsequent Chromium run uncovered two obsolete expectations. The raid driver left the menu open so simulated time could not advance, and the live texture budget omitted the shared 32 by 32 contact map. The updated checks resume via the menu, require all requested steps and count exactly one shared texture when sunlight is active. The rerun of those suites and related save, load and replay cases passed all 23 checks.

## Round outcome

Approved.
