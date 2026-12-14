# Review 19: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/gpu14.patch` has SHA-256 `bff40f592b05c947eb33608ba3f6f7b6fa3826526696cc7335ac3018b80c8176`.

## Reviewers and coverage

Codex review_whole examined the camera, cover silhouettes, selection and recovery.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Changes requested.** Bounded R10 graphics review on base `73bb02632cd257be3f8cf084bdfb46e630952472`. Verified `gpu14.patch` SHA-256 `bff40f592b05c947eb33608ba3f6f7b6fa3826526696cc7335ac3018b80c8176` and all 12 resulting blob IDs against the source inspected.

1. **Medium — assisted selection can outrank a direct ground target.** `src/rendering/voxel/aoeVoxelHitProxy.ts:162–175` checks only for a model or voxel hit at the center. `src/input/voxelSelectionController.ts:275–284` separately collects direct ground targets and prepends all renderer hits to them. A click in a friendly ground circle with no triangle at the center but an enemy boot one pixel away can select that enemy, bypassing `entityHitTest.ts:299–306`. A gap in a selectable building footprint has the same problem. Pass whether ground targets were empty into the assisted lookup. Test a center geometry miss with a direct friendly ground target and an adjacent unit, alongside a direct face and truly empty ground. `tests/rendering/AoeVoxelWorldRenderer.test.ts:172–184` covers the isolated anchor, zoom and command exclusions.
2. **Medium — visible rigid units count as cover.** `src/rendering/foundry/material.ts:70–79` selects the stencil reference by pose atlas presence. `WorldModels.ts:162–171,189` puts ships, siege units, war wagons, standards and held items in scenery, writing the same 1 as buildings. Where a covered unit projects behind a nearer visible ram, its cue can pass both the depth and stencil tests on the ram. The cue consumes the bit correctly, but on the wrong surface. Rigid unit geometry should write 0 while preserving hit surfaces. `tests/rendering/worldModels.test.ts:144–169` checks materials by batch name and misses this assignment. Include a vehicle and its attachments in the ownership check.
3. **Lower exposure — one mixed frame on context recovery.** `src/rendering/voxel/AoeVoxelWorldRenderer.ts:281,318–327` installs the latest ground and models. The real `voxel/src/three/ThreeRenderRuntime.ts:395–420` first draws its previously presented voxel content on recovery. Change bridge or fog viewpoint during loss and the old health bars or rings can briefly appear on the new scene. Interaction remains gated by epoch and revision. The fake in `tests/rendering/helpers/fakeVoxelRuntime.ts:46–49` immediately presents the latest accepted content on returning to running. Model the real two-step recovery and reconcile any pending revision before displaying the recovered frame.

The camera updates bounds only after a successful replacement. `tests/app/createApp.replayRollback.test.ts:87–110` covers both directions and rejection. The cue candidate list excludes fog memory, direct center geometry disables assistance, and commands bypass it. Moebius retains its depth-only fallback by design.

**Limits.** Source and test inspection only. These are source traces. I did not run tests, builds, browser or GPU checks, or edit the checkout.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F46 | [Direct ground target lost to a nearby unit](#reports) | Accepted. A click assist should keep existing direct hits. | Restrict the one-pixel selection fallback to empty ground with no hit. Commands keep their exact targets. |
| F47 | [Visible vehicles included in cover](#reports) | Accepted. A visible unit must keep its own colours. | Separate rigid units and tools from scenery and set the stencil reference by surface. |
| F48 | [Stale overlays on recovery](#reports) | Accepted. A restored device could draw part of an earlier frame. | When installation changes the snapshot during restoration, refresh the overlays before presentation with a bounded zero-delta pass. |

## Verification

Traced each issue against the implementation. See round 21 for reruns.

## Round outcome

Rechecked in round 21.
