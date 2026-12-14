# Review 162: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/north133.patch` has SHA-256 `ffa85d369049d7d7b39f862c9351da25561aaccb2de5053adf11cc41375c08dc`.

## Reviewers and coverage

Codex review_whole checked northern profiles, procedural clothing, prop bindings, shared cut and finish boundaries, motion and regression coverage against the frozen change.

## Reports

### Codex review_whole

**Approved.** Work 156 round 162, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 40 paths and manifest SHA-256 `e4dbae908aa402b54e84ea70621087c6b49c101e52c083961132cd7eb4d138f0`. Comparing pre133 with those files reproduced patch SHA-256 `ffa85d369049d7d7b39f862c9351da25561aaccb2de5053adf11cc41375c08dc`.

No material findings. The four bodies preserve both wrist sockets and all sole supports at both detail levels. The profile selects the left roundel for Militia, Throwing Axeman and Huskarl, leaving Woad Raider and Berserk free of it across ranks. The nine profile cases cover right-hand placement during walking and actions. The shared cut helper reduces by finish. Packed bodies have valid joint indices, no overlapping finish assignments or collapsed body triangles, and 11,847–11,892 full triangles against the 12,000 limit. All other previously packed models in scope remain unchanged.

Static review only. I checked the supplied stride views, 56 matching bake entries, 14 original failures and the corrected triangle overrun. Logs show 534 focused and 66 browser passes. Both builds reached 60 fps close up and 59–59.2 fps in the paired village measurements. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Fourteen assertions failed against the former shared costume. The fitted outfits passed all 534 focused and 66 browser tests. TypeScript, lint, build and 56 repeated pack checks passed. Of 59 matched views, 32 were identical and 26 tracked the changed profiles and their shadows. The last, wrapLow133, differed by one channel level on 158 pixels at the lower right. The inherited actors and 135 existing scenery models remained identical by ID except the recut swordsman. Checked a 198 frame motion sample and two runs in each order with 60 fps close and 59 to 59.2 fps in the village.

## Round outcome

Approved.
