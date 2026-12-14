# Review 95: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/crowd70.patch` has SHA-256 `a82834412af8c23a2c23a697024d04580129434f1de5f9f286cca2dc7a4540a7`.

## Reviewers and coverage

Codex review_whole checked the stencil and depth paths, mesh sorting, rigid and animated poses, team lighting, visibility and tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 95, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all twelve files in manifest SHA-256 `bec7e723fc75d1fbc4bac189e5606768b95847b3e4cdaae9ef7dcbe7dd6b1651`. Comparison against pre70 reproduced patch SHA-256 `a82834412af8c23a2c23a697024d04580129434f1de5f9f286cca2dc7a4540a7`.

No material findings. The installed Three build passes the original instance index and camera depth after culling. Selected instances lead the stencil pass, then nearer ones. The fallback reverses the order. The combined batch copies poses by slot and resets joint zero for hulls and oars. The existing visibility filter excludes memory. The captures show distinct owner dyes and the nearer red player regaining the overlap on deselection.

The tests inspect actual indirect draw indices, mixed slot reuse, pose storage growth and rendered pixels. Supplied logs show four initial failures, then 820 rendering passes, 14 browser passes, nine repeats and three software checks. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

820 unit and architecture checks, 14 browser cases, nine repeats and three software cases passed. The production build, type check, lint and eight frame comparisons passed. The old build kept the distant blue player over red after deselection. The same input in the new version restored 838 covered red pixels at tick 24.

## Round outcome

Approved.
