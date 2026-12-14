# Review 52: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/pivot36.patch` has SHA-256 `ace3b77044c7e5c1548446fd1f6ad759b07c108216452c98f5dd556e936ccc72`.

## Reviewers and coverage

Codex review_whole checked only F69 and its new geometry regression test.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 52, R10. F69 is resolved. ModelBatch now centers only the decoded smoke geometry, once before submission. Rotation and radial fade share the same origin.

The new assertion inspects the submitted geometry’s bounds. It caught the prior 0.850651 sum of extrema. The supplied green log reports all 29 checks passed. The vapor36 comparison shows soft lower edges on the house, tower and town center.

Both supplied hashes matched. Both files reconstructed from pre36r match the manifest and checkout. Static recheck only. Patch SHA-256 `ace3b77044c7e5c1548446fd1f6ad759b07c108216452c98f5dd556e936ccc72`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F69 | Misplaced radial smoke fade. | Fixed. | Both the bounds and the pixels confirm that the centre is correct. |

## Verification

The new check reproduced the old offset. All 29 focused tests, lint, build and the four marker tests on GPU, in software and at double resolution passed. Five direct recheck views and the 14 original comparisons kept the changes on damaged roofs and overlying smoke. Both undamaged controls matched byte for byte.

## Round outcome

Approved.
