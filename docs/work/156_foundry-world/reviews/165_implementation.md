# Review 165: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/cases136.patch` has SHA-256 `4da124c751ed4f91bcce60a83fdcfa368f1dcecd2ae54e477257f3979aefd85e`.

## Reviewers and coverage

Codex review_whole checked the shared model before and after the repair, the six profiles, both levels of detail and the edge coverage tests.

## Reports

### Codex review_whole

**Approved. F95 resolved.** Work 156 round 165, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 11 paths and manifest SHA-256 `ab22f53a0391c0cf6a71b9898bc895ab6715d2623f3d218254b97cbbe9199ac2`. Comparing pre136 with those files reproduced patch SHA-256 `4da124c751ed4f91bcce60a83fdcfa368f1dcecd2ae54e477257f3979aefd85e`.

I matched 112 donor case triangles in the old shared marksman prefix and zero after the fix. Both detail levels lose exactly 112 triangles and retain the same rig. The two Chu Ko Nu ranks get one back case. Crossbowman, Arbalest and both Conquistador ranks get one belt pouch. Tests inspect the fixed geometry and count every submission separately in both poses at both levels. The three edge-on checks measure a central cross-section over 180 angles at a reference scale. The supplied side and rear views and enlarged game comparison support the change.

Static review only. Supplied logs show nine initial failures, 607 focused passes, 66 browser passes and 56 matching bake entries. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F95 | Both Chu Ko Nu ranks retained the embedded hip case under a separate back case. | Resolved. | Removed the embedded case and tested both the fixed mesh and every accessory draw on all six profiles. |

## Verification

Nine new cases failed before the repair. All 607 focused tests and 66 browser tests passed. TypeScript, targeted lint, the production bundle and all 56 repeat bake entries passed. Four assets changed and one was added. The other 166 matched. Minimum center widths in a 180-angle sweep at 56 pixels per unit were 1.17, 1.21 and 1.19 pixels. Matched game frames showed local equipment and body changes, with 16 control images unchanged. One additional view varied by one shade in two pixels. Close runs held 60 FPS. Paired village runs were 59 to 59.2 FPS on this host.

## Round outcome

Approved.
