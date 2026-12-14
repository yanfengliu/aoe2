# Review 108: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/hall83.patch` has SHA-256 `dbcb42344db8da8c95d8a6c8ca5623de2a162f991af6e5d200858323916e9b25`.

## Reviewers and coverage

Codex review_whole checked the building-card correction for F85, including retained references, the terrain skip and direct replay capture.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F85 resolved.** Work 156 round 108, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all eight targets in manifest SHA-256 `727ea50fc8466fc1edc2c0fadfc185b1052925ba11d96a8caadb2448259f834d`. Comparing against pre83 reproduced patch SHA-256 `dbcb42344db8da8c95d8a6c8ca5623de2a162f991af6e5d200858323916e9b25`.

Every single replay card now requires a current, visible generation. Lost sight hides health, inventory and queue while retaining the reference through a seek. The ordinary projection supplies its nonterrain list even on misses. Tests cover a real Town Center click, loss and restoration of its card, and zero terrain reads on a miss.

The supplied logs show the earlier failures, then 473 unit and 64 browser passes. Only the two hidden Town Center pairs changed among eight captures. The comparison shows the exposed card and production queue removed. Static recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F85 | Hidden Town Center health, inventory and queue. | Resolved. | The bridge checks the current projected generation and ignores the terrain prefix. |

## Verification

The original code returned the hidden card in simulation and the browser. A second failing regression counted a terrain read to a missing resource. The repair passed 473 unit tests and 64 browser tests, focused lint and type checking. Four direct picks across two perspectives gave eight captures. Only the two hidden Town Center panels changed. The clipped empty label still announces no selection for accessibility. All queue and detail elements are absent.

## Round outcome

Approved.
