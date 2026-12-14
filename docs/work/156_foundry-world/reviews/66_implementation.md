# Review 66: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/project48.patch` has SHA-256 `85b4ca050ddb2b881b960cbc8e1d27063921913408c45a93d98cafac343f07df`.

## Reviewers and coverage

Codex review_whole checked render subscriptions, output order, on-read projection, selection and generations.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 66, R10. No material findings. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and all 11 manifest entries matched. Diffing the listed files against pre48 reproduced patch SHA-256 `85b4ca050ddb2b881b960cbc8e1d27063921913408c45a93d98cafac343f07df`.

The last output system flushes state, queues invalidations, then releases the recorder guard before engine diff delivery. Only the adapter receives a presentation copy. I traced live component queries, both sides of selection changes and the adapter’s generation checks through recycled IDs. Headless stepping stays disconnected and immediate reads still rebuild the snapshot.

Static review only. The supplied logs show the subscription check catching two listeners before the change, then 23 passing checks covering lifecycle, full projection comparisons, paused input and headless reads. Build succeeded and the lint log was empty. I did not run gates or assess the ongoing long runs.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The new subscription test caught two listeners on the old path. All 23 targeted cases then passed, along with lint and the build. Four 1280 × 800 browser captures were byte-identical. Eight interleaved match windows over 26,449 ticks had 417 matching save and frame hashes. All saves also matched the earlier movement run. In the live projection profiles without recording, copying tick diffs fell from 12.49% to 6.28% of CPU time at 319 units and 254 buildings and from 12.41% to 6.40% at 89 units and 64 buildings. Refresh preparation rose from 0.16% to 0.44% and from 0.17% to 0.21%. For the whole-step sanity check, elapsed time was 4.2% to 6.8% lower across the eight interleaved pairs. Seven background Node processes were busy during the sample. This does not measure GPU work or guarantee a frame rate.

## Round outcome

Approved.
