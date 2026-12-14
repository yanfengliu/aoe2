# Review 55: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/work38.patch` has SHA-256 `3fc5b2f53631cc21abef30f40c2f1a43bd52c85e0314137214e716cb30f3c79d`.

## Reviewers and coverage

Codex review_whole checked work direction, crew spacing, fog, load and replay, gait, repair progress, completion and regression coverage.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 55, R10. No material findings in the requested scope. I verified both supplied hashes and reconstructed all 21 files from pre38 and the patch against the manifest and checkout. Patch SHA-256 `3fc5b2f53631cc21abef30f40c2f1a43bd52c85e0314137214e716cb30f3c79d`.

Only local villagers receive a copied site reference. Facing requires a visible current-generation target. Bridge replacement resets pose and spacing history. Crew offsets leave travel, commands and saves unchanged. Repair HP increments, completion and queued site changes invalidate the displayed state.

I reviewed the load, rewind, visibility, spacing and incremental repair tests, both visual comparisons, the failing cases and the supplied 1,175 passes. All four movement traces recorded zero jumps. Static review only. I did not run gates or interact with the game.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | No further review for this change. |

## Verification

The initial tests showed a missing work target, a miner facing away, a completed repair still playing, stale vehicle health, overlapping miners and a large step during a turn. The fast and reference renderer then disagreed on a new pose. The shared animation path fixed it without changing the reference adapter. All 1,175 focused tests, 88 browser checks, type checks, affected lint and the production build passed. Fifteen pairs of GPU captures showed changes around working figures and their markers. Four unrelated views matched byte for byte on decoded pixels. In four late saves, 286,413 steps measured at six frames per tick stayed below four pixels at normal zoom. The closest pair had a gap of 6.03 pixels.

## Round outcome

Approved.
