# Review 96: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/roofs71.patch` has SHA-256 `29a61783f84df73b0853287b2d208a82e7c5bae25a4adaa9dade613ed0295cb7`.

## Reviewers and coverage

Codex review_whole checked projection reuse with moving units, changes of shape, fog, replacements and reset.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 96, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all five files in manifest SHA-256 `31b107acd961d4592a129df6dde6c3b76fd2aea0aabb3c50c995afe13a628078`. Comparison against pre71 reproduced patch SHA-256 `29a61783f84df73b0853287b2d208a82e7c5bae25a4adaa9dade613ed0295cb7`.

No material findings. The weak map keys projections by immutable part arrays. Changes to the view, wall axis, generation or shadow mode replace the parts, and reset discards the preparer's keys. Memory is excluded before lookup. Each frame still tests current body positions against visible buildings. The regression checks motion, fog, replacement, shadow changes and reset.

Five supplied pairs match on ordered hashes and 93,978 cues across 1,280 frames. Polygon builds fell from 973,380 to 2,416. Logs show the regression failing before the fix and 858 unit and 14 browser checks passing afterward. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

858 unit, script and architecture checks and 14 browser cases passed. Nine screenshot pairs held the world fixed and only the replay stamp differed. Five matches matched on submitted frames and visible silhouettes. In two pairs of 14-second GPU runs on M5 the mean time in a frame callback fell by about 0.4 ms for both measured towns, 0.9 to 1.0 busy CPUs.

## Round outcome

Approved.
