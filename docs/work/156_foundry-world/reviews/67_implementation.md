# Review 67: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/sight49.patch` has SHA-256 `2207d6f37f0e55dabe2567af1d2ef24a6908473c49f7cbc71b8d839e2a619df3`.

## Reviewers and coverage

Codex review_whole checked fog projection, lifetime, ordering and replay behavior.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 67, R10. No material findings. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and all three manifest entries matched. Diffing the files against pre49 reproduced patch SHA-256 `2207d6f37f0e55dabe2567af1d2ef24a6908473c49f7cbc71b8d839e2a619df3`.

I traced source changes, player resets, reads before publication and reuse of sorted exploration for previously drawn owners. Returned coordinates, merged indices and saved arrays are independent of the caches. Numeric unions preserve row order within each owner and first occurrence across allies. The projection retains the frame-width fallback. Save and replay slot formats are unchanged.

Static review only. The supplied logs show three original failures, then 49 passing checks, a completed build and no lint output. I inspected the randomized comparison and its log covering 8,192 changes and 292 reloads, and verified all six screenshot pairs had matching hashes. I ran no tests or experiments.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Three tests reproduced the mutable snapshot, mutable positions and redundant scan. All 49 cases, lint and the build passed after the fix. Six captures in two art styles had no changes. The isolated engine comparison covered 8,192 source changes, 6,767 frames and 292 reloads. An interleaved run through two island saves and a late skirmish compared 7,070 ticks at 112 checkpoints with equal game and frame data. The share of CPU time in the engine’s explored-cell listing fell from 0.84% to 0.07% in the eight-player match. The paired step-time changes on the two towns were within a percent, below the noise floor. Chrome was active during the profiles.

## Round outcome

Approved.
