# Review 115: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/exits89.patch` has SHA-256 `7900b28d9ad7bb9061d5e752659d677367cc114fbdc3874692a2835c3c5fd621`.

## Reviewers and coverage

Codex review_whole checked the alternate work exit, occupied cells, legacy behavior, ownership and player control.

## Reports

### Codex review_whole

**Approved.** Work 156 round 115, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 12 files in manifest SHA-256 `3b3a7c67610fec7f5f7338e418bd42f010d310f93623c45a9323ac9475f2c22f`. Comparing against pre89 reproduced patch SHA-256 `7900b28d9ad7bb9061d5e752659d677367cc114fbdc3874692a2835c3c5fd621`.

No material findings. Only current computer Villagers leaving Town Centers consider nearby work. The bounded search filters visible, productive targets by resource, ownership and danger, preserves the front exit within 16 safe steps and keeps perimeter ties stable. Alternatives undergo the existing egress check. Full tiles still use the standard nearest-free-slot fallback, so the actual landing can differ from the preferred cell. Player and legacy exits retain the old ordering. Training still passes the unit domain.

The supplied logs show the divided-town failure, 128 focused passes and three self-play passes. The saved trace shows worker 2501 gathering immediately at (47, 26). Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The new divided-town test reproduced the long detour. Six village controls, 122 related tests, two long matches and a relic scenario passed. The frozen save changed the observed planned walk from 116 steps to none. The matched games and their limits are in the computer matches investigation.

## Round outcome

Approved.
