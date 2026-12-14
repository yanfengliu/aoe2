# Review 21: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/gpu14b.patch` has SHA-256 `5d77fee088b6a2de89ab49cfcc1c05e80fe57d3ca30e89d6459ca3a10994fc1e`.

## Reviewers and coverage

Codex review_whole rechecked the three changes from round 19.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Approved.** All three GPU14 findings are resolved in the reviewed code. I verified base `73bb02632cd257be3f8cf084bdfb46e630952472`, `gpu14b.patch` SHA-256 `5d77fee088b6a2de89ab49cfcc1c05e80fe57d3ca30e89d6459ca3a10994fc1e` and all 17 resulting Git blob IDs.

1. **Selection.** `src/input/voxelSelectionController.ts:275–285` allows adjacent samples only when the ground stack is empty. `AoeVoxelGameView.ts:103` forwards the flag to `AoeVoxelWorldRenderer.ts:443–458`. Direct faces retain priority. `tests/input/voxelSelectionController.test.ts:31–46` covers an enemy beside a friendly target, empty ground and an exact face.
2. **Rigid units.** `WorldModels.ts:119–130,166–175,193` separates vehicles, standards and held items from cover. `material.ts:75–84` uses explicit stencil ownership. `ModelSurfaces.ts:41–48,118–129,154–155` reads each entity’s actual batch for hits, transforms and outlines. `tests/rendering/worldModels.test.ts:144–190` checks visible parts on five unit types and both cue materials.
3. **Restoration.** `AoeVoxelWorldRenderer.ts:162–165,323–341` uses the final draw metrics. `WorldFramePresenter.ts:20–36` handles a pending revision or epoch during recovery with one additional draw at unchanged animation time before returning. `tests/rendering/AoeVoxelWorldRenderer.test.ts:135–165` simulates a map switch during loss, the restored old overlay, the pending commit and a return to one draw per frame.

**Limits.** Static follow-up on those three changes and test sources only. I did not independently run tests or inspect GPU output. No checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

69 focused rendering and selection tests passed. The combined rerun after both sets of fixes also passed all 54 Chromium tests.

## Round outcome

Approved.
