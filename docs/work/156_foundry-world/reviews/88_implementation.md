# Review 88: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/work64.patch` has SHA-256 `56712d638419f3d22fb06109a883e61cf9344757a3827680ac4f185ccfd41420`.

## Reviewers and coverage

Codex review_whole checked the work and movement changes, publication of rare changes, the replay tests and costs.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 88, R10. No material correctness findings. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All 14 files matched manifest SHA-256 `59ee9e1218d33e218cfdfd527001847d5e3c1387a3e658aff54babd29329c87d`. Comparing against pre64 reproduced patch SHA-256 `56712d638419f3d22fb06109a883e61cf9344757a3827680ac4f185ccfd41420`.

Worker and scout changes publish at the end of output before recorder delivery. Per-world weak keys follow component replacement and the baseline copies nested credits. Depleted resources exit before publication unless reseeded. Damage, upgrades, ownership and sight use existing component writes. No new registration or save field is needed.

Supplied logs show 268 passing checks and exact state at 99 checkpoints over 3,249 ticks. The single view difference at tick 14044 clears a stale mining pose and agrees with a fresh projection. The 420-tick recording sample rose from 47.2 to 67.6 MB retained, 113.0 to 135.6 MB exported and 11.7 to 13.7 seconds. That cost remains for the planned tuning pass. Static review only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | Track memory cost in the next measurement. |

## Verification

An opening position lost changes to four workers, one scout and a sheep. Ownership, upgrade, visibility and damage cases also failed before publication. All 268 targeted checks now pass, along with TypeScript, lint, build and 99 paired replay comparisons. Pixel comparisons across seven saved views changed only worker poses and their spacing, with no minimap changes. The next visual pass follows one worker through the brief pause on delivery.

## Round outcome

Approved. The replay fix uses the existing component change format.
