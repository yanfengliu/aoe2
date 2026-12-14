# Review 114: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/claim88.patch` has SHA-256 `7a4961609133828c3d5c629e38f4392f30dd89bb8a3be0551cc97446cd7d1495`.

## Reviewers and coverage

Codex review_whole rechecked the competing claims in F87 and F88, hunt assignment and historical order.

## Reports

### Codex review_whole

**Approved. F87 and F88 resolved.** Work 156 round 114, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and seven files in manifest SHA-256 `31dd6a2c0748cb0caf033e39a7b958b7c97812111ca13f5bc2a9bf711bffa393`. Comparing against pre88b reproduced patch SHA-256 `7a4961609133828c3d5c629e38f4392f30dd89bb8a3be0551cc97446cd7d1495`.

Current games reserve responders before Dock and ordinary builder selection. Existing shelter orders renew the reservation during grace and on the return decision, so neither builder fallback can interrupt them. Hunting skips both claimed workers and workers with standing orders. Legacy replay keeps the former phase order and omits the new exclusions.

The supplied logs show all three conflicts reproduced before repair, then 116 focused passes and three self-play passes. I traced the all-clear claim in code. Static recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F87 | A worker can be reassigned on a quiet decision. | Resolved. | Reserve until the all-clear order has been issued. |
| F88 | Dock construction can compete with an alarm. | Resolved. | Make reservations before the first builder choice in current matches. |

## Verification

Three new tests reproduced the conflicts, including hunting. All 116 focused tests and three longer simulation tests passed. TypeScript and lint passed. Three Coastal snapshots kept identical bytes.

## Round outcome

Approved.
