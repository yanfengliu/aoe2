# Review 161: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/weave132.patch` has SHA-256 `4f1a28c432fd5e85135be1715056d497d237626543f4c4eaf26cef5d025427c0`.

## Reviewers and coverage

Codex review_whole inspected model choice, regional clothing, complexity limits, joint weights, moving clearance, stride and tests for the two rebuilt bodies.

## Reports

### Codex review_whole

**Approved.** Work 156 round 161, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 25 paths and manifest SHA-256 `14d224e63429f6ee215962c7105f2e158e68dafd0d0b30e985bf65d1afeb8b1b`. Comparing pre132 with those files reproduced patch SHA-256 `4f1a28c432fd5e85135be1715056d497d237626543f4c4eaf26cef5d025427c0`.

No material findings. Eagle and Jaguar Warriors retain the warrior rig. The Hand Cannoneer and both Janissary ranks use the new long coat. The sleeve and studio helpers preserve the existing arm weights and transforms. Both meshes keep the garment prefix and sole supports at field detail. Dye stays on cloth. The warrior uses all 32 joint slots including the moving front panel. The two full meshes have 11,882 and 11,859 triangles, within the existing limit.

Static review only. I checked the supplied images, 54 matching bake entries, the original clearance and stride failures, and the corrected calibration against the unchanged slip limits. The reported minimum front-panel gap is 16.7 mm over 96 walking poses. Logs show 493 focused and 66 browser passes. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Eight tests failed on the old art. Initial integration exposed the missing stride length and panel overlap. After correction, all 493 focused and 66 browser tests passed. TypeScript, lint, build and repeat pack passed. The 59 matched views showed the new characters in 17 and no changes in 42. The packed cloth cleared by 16.7 mm across 96 sampled walking poses. Checked a 198 frame motion study and two paired runs in each order at 60 fps close and 58.8 to 59.2 fps in the village.

## Round outcome

Approved.
