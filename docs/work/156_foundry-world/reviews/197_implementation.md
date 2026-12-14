# Review 197: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/peak164.patch` has SHA-256 `3c288276b3f1eedce9a2c809e99b7b8b57dad9dc71d75b52dc5a3bdc1b3e808b`.

## Reviewers and coverage

Codex review_whole checked projected peaks, cached transforms and wall axes, the full rotor sweep, the unchanged unit and drag paths and regressions for clicks on the horse and yaw on wagons.

## Reports

### Codex review_whole

**Approved.** Work 156 round 197, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, nine files and manifest SHA-256 `cdc2beee46934a147ca28f7a55d761ccb68753afa6bde616dd496153fcfaeefc`. Comparing pre164 with the working files reproduced patch SHA-256 `3c288276b3f1eedce9a2c809e99b7b8b57dad9dc71d75b52dc5a3bdc1b3e808b`.

No material findings. Geometry IDs and the projected matrix columns distinguish shape, scale and orientation. Ground height is applied per instance. The windmill calculation restores the shaft origin and bounds each rotating point over a full turn. Marker submission follows mesh placement, preserves the overlay order and skips fog memory. The supplied 640 and 800 px views and Wonder capture show clear separation.

The stable ray now distinguishes the horse from the empty stall. The wagon check recomputes pose and projected crown across twelve headings. Logs show 12 initial meter failures, 1,146 unit and 70 browser passes and steady sampled rates. Wall axis changes were checked statically. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The first meter test confused the selection ring with the bar. Locating the meter explicitly left 12 failing projection checks on the previous version. All 58 focused checks, 1,146 targeted tests and 70 browser tests passed with the fix, alongside type check and focused lint. Twenty paired views plus five further pairs at 640, 800 and 1280 pixels confirm the shift stays at building bars. Seven unselected or unit controls were identical. The first close Wonder was obscured by the HUD and was repeated further out. A 26-pixel HUD edge drift was at most four levels. The stable now verifies a nearer hit against a ray into the empty stall. The wagon test recomputes posed hull and meter height for every heading. Matched runs held 60 fps close up and 59.2 for the village.

## Round outcome

Approved.
