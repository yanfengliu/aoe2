# Review 23: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/fog15.patch` has SHA-256 `821936f4f3e95348f2f05d66ccbdf899861183dabd85e64d1d2ce346be55d5ea`.

## Reviewers and coverage

Codex review_whole checked shroud lighting, cache reuse and recovery with device changes.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Changes requested.** Bounded R10 review of the fog and contact-shadow changes since the previous graphics follow-up. Verified base `73bb02632cd257be3f8cf084bdfb46e630952472`, `fog15.patch` SHA-256 `821936f4f3e95348f2f05d66ccbdf899861183dabd85e64d1d2ce346be55d5ea` and the 13 resulting Git blob IDs at intake. References are to that snapshot.

1. **Medium — paused restoration can lose or duplicate the fallback shadows.** `AoeVoxelWorldRenderer.ts:162–166,248–250,323` switches sunlight and ground contacts when the context returns. `aoeVoxelEntityPrep.ts:187–193` invalidates only future snapshot preparation. `AoeVoxelPresentationCoordinator.ts:188–194` skips the snapshot while the paused tick, interpolation and interaction remain unchanged. Restore a hardware Natural frame in SwiftShader and both sun and contacts disappear while the old snapshot still lacks projected patches. The reverse transition can retain duplicate patches. Refresh the accepted scene once when the shadow mode changes on recovery. Test both directions at a fixed tick. `tests/rendering/sunShadows.test.ts:43–59` explicitly creates a new snapshot, hiding the missing refresh.
2. **Low — public matrix-write counter accumulates contacts forever.** `GroundContacts.ts:43–58,65` never resets writes, while `ModelBatch.ts:90–93` resets its count for each update. `WorldModels.ts:348` adds them together. One actor update followed by an empty frame still counts a write in this patch. Reset writes in begin and assert the total on the empty and fallback frames.
3. **Low, sparse inputs only — visible neighbours absent from the terrain list can leave the shroud stale.** `aoeVoxelTerrainFrame.ts:176–180` reuses identical visible rows, while `aoeDeGroundDecor.ts:14–29` also uses visible indices missing from those rows. With the existing fog-cache helpers, use only `tile(1,1,true)` on a 3×3 map, Natural fading, no surf, explored [4], and change visible [4] to all nine indices. A fresh cache lights the centre, the shared cache retains the dim result. Include changed visibility in the sparse reuse guard and compare with a fresh frame. This synthetic case does not affect complete grids.

I found no new sight disclosure in the dense visibility masks or shader. The dim margin, lit-side setting, contact resource release, restoration test’s public state and delayed isLive callback look consistent. Static source and test inspection only. No tests, builds, GPU or browser checks, or checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F53 | [Paused recovery](#reports) | Accepted. The replacement renderer may require different shadow geometry. | Retain the shadow mode with the accepted model frame. Invalidate the paused snapshot once if the active mode differs. |
| F54 | [Contact counter](#reports) | Accepted. An empty scene reported eight writes from previous frames. | Count the actual contact instances submitted for the current frame. Remove the separate accumulator. |
| F55 | [Sparse light cache](#reports) | Accepted. Revealing a missing tile can change its neighbour’s light on a sparse map. | Compare the sight list when reusing a visible subset under the shroud. |

## Verification

All three additional regressions failed as expected. The remaining 26 in the same five files passed.

## Round outcome

The recheck follows in round 24.
