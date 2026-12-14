# Review 40: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/trips27r.patch` has SHA-256 `34064e281e3234c50baed938fff6c0a4028a15e33935c330ed6171efb468a350`.

## Reviewers and coverage

Codex review_whole checked only the F64 and F65 repairs and their regression tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 40, R10 recheck of both round 39 findings only.

- `movementPlanOps.ts:360–379` restores historical failed worker/node pairs through a shore change until the structural revision changes. `gatherRouteCache.test.ts:65–76` checks immediate recovery in current mode, continued failure in legacy mode and success in both after revision.
- `villagerGatherAssignment.ts:343–379` keeps the alternative first step in both safe searches, with the same per-list probe cap and dangerous fallback. `gatherHomeRange.test.ts:93–114` excludes the sole home node and selects the equally close, shorter-haul south option over the stalled east step.

Both patch and manifest hashes matched. All four files matched the manifest directly and reconstructed from `pre27r`. The supplied red log shows both exact failures. The focused log shows both suites passing and 155 passes overall. The TypeScript and lint logs are empty. Static recheck only, no independent runs.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F64 | Historical gather failure memo. | Resolved. | Current walkers retry from the new starting cell. Historical playback waits until the structural revision changes. |
| F65 | Reacting to traffic when widening a safe search. | Resolved. | The test excludes the only nearby node. The bounded wider search picks the alternative opening. |

## Verification

Both reproduction tests failed before the change. All 155 focused tests in 24 files then passed, as did TypeScript and lint. The four current files matched the input. Paired matches and reloaded checkpoints were assessed separately.

## Round outcome

Approved. No unresolved finding in the two repairs.
