# Review 93: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/water68.patch` has SHA-256 `9dfae7772e6b7a49ad3b85f19931d5f07791d7d7d23daf52cc70f2babcff34cf`.

## Reviewers and coverage

Codex review_whole checked water alignment, clock ownership and rollback in the renderer.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 93, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all eight files in manifest SHA-256 `0e494424f8895de93d4678c9b5830264feed9645bc08a0d0345255388d7ff433`. Comparing against pre68 reproduced patch SHA-256 `9dfae7772e6b7a49ad3b85f19931d5f07791d7d7d23daf52cc70f2babcff34cf`.

No material findings. The runtime and hit geometry share the monotonic clock. Rewinds and bridge swaps retain that clock and offset each crest by the signed fractional period on freshly packed data. The delta path compares phases, unchanged forward frames reuse the water batch, and rollback restores the previous offset with its adapter.

Both the phase regression and the opening-frame comparison failed before the fix. Supplied logs show 811 rendering passes, 15 browser passes and 14 further rewind checks including WebKit and doubled scale. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

811 rendering cases and 15 browser checks passed. Four maintained captures plus fresh-launch repeats matched on all game pixels outside the timeline. The live capture matched before and after. Fourteen further replay rewinds passed including WebKit and doubled DPI.

## Round outcome

Approved.
