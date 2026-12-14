# Review 172: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/mutable142.patch` has SHA-256 `ed911c8459669d0c06a8dec6d547bf3c7dd368f03e27ed12d2587c3a7ea9051a`.

## Reviewers and coverage

Codex review_whole verified the renderer snapshot fix for F96. Checked which references are retained and which remain live, nested work and animation data, validation and runtime coverage.

## Reports

### Codex review_whole

**Approved. F96 resolved.** Work 156 round 172, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all six files and manifest SHA-256 `4b3561085f05cff47216ba62722fc81c8af10a6c07bacc6b48187db05f573950`. Comparison with pre142k reproduced patch SHA-256 `ed911c8459669d0c06a8dec6d547bf3c7dd368f03e27ed12d2587c3a7ea9051a`.

Still and mobile cache entries and hit records now own independent copies of the projected view, including attack and work target data. Current poses retain the live view on both cache paths, preserving work direction and finishing strokes keyed by object identity. Both shadow paths cover same-heading movement and a stationary fall. The revised tree test compares against fresh geometry, accounting for tile-dependent rotation and variety.

Static recheck only. The six reproductions failed before the repair and passed afterward. Supplied logs show 157 focused, 1,484 broader and 29 browser passes. The ten supplied capture pairs match byte for byte. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F96 | In-place edits could leave a stale model outline and hit state. | Resolved. | Snapshot the view and both nested records on cache misses. Exercise in-place movement and death with both shadow paths. |

## Verification

All six regression cases failed before the fix. An early test assumed that a tree kept the same orientation across cells. Comparing with a fresh adapter at the destination accounts for the cell-dependent species and rotation. Passed 157 targeted and 1,484 broader tests, 29 browser cases, TypeScript and lint. All ten views matched the originals. Two mixed-group preparation runs averaged 0.206 ms across medians against 0.612 ms. Close view held 60 FPS and the eight-player trial gave 59.2 FPS twice.

## Round outcome

Approved.
