# Review 51: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/roofs36.patch` has SHA-256 `875d63ad80cc6c12ed383bc0ed0b697d1d93fd1e2729a4719f7b7b616a45a9da`.

## Reviewers and coverage

Codex review_whole checked the first-frame damage projection, construction, fog, effect lifetime, the art bake and pixels.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 51, R10. One smoke rendering defect.

`src/rendering/foundry/material.ts:58–74` assumes smoke is centered at zero. `decodeArtwork.ts:87–88` grounds rigid geometry at Y=0. The 12 decoded smoke vertices span 0 to 0.850651, placing the center at Y=0.4253255. Under the game’s isometric view the projected center is 0.36834 from the shader origin, so the radial fade there multiplies opacity by only 0.147. The strongest opacity falls near the bottom silhouette and cuts off sharply, visible on the watch tower. Center the smoke geometry once in `ModelBatch.load` or compute the fade from the true local center. Verify the actual submitted geometry against the shader center. The existing smoke test reads instance positions and alpha, which miss this mismatch.

The paused live and loaded projections share the strict below-40% threshold with the sweep. Construction and fog memory stay separate. Roof anchors follow the drawn transform, effects are excluded from picking and both batches reset and dispose. I inspected the supplied hearth and repair comparisons and tower capture. The focused log reports 1,051 passes.

Both supplied hashes and all 15 files matched pre36 plus the delta. Only the flame changed inside the baked pack. Static review only, no test run or rebake. Patch SHA-256 `875d63ad80cc6c12ed383bc0ed0b697d1d93fd1e2729a4719f7b7b616a45a9da`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F69 | Grounded coordinates shift the smoke fade to the lower edge. | Accepted. | Centre the smoke geometry once per batch and assert its submitted bounds. |

## Verification

All 1,051 focused tests passed along with type checking, lint, the build, 55 GPU browser tests and four marker tests each in software and at double resolution. Fourteen fixed views covered multiple zoom levels and both styles. A 315-frame clip included 225 frames of a right-click repair with the correct fire count on both sides of tick 105. The recording also showed a worker activity label that needs a separate correction.

## Round outcome

Changes requested. Recheck F69 only.
