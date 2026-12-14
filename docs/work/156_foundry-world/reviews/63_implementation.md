# Review 63: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/sails45.patch` has SHA-256 `b1ecbd98d125a33de77deecf9e87ffbd6a62b8ae3c012f9de5cea36d8bc942b4`.

## Reviewers and coverage

Codex review_whole checked sail visibility, distance-driven oars, picking, the generated model pack and the preview.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 63, R10. No material findings. Both supplied hashes matched. Reconstructing all nine entries against pre45 reproduced patch SHA-256 `b1ecbd98d125a33de77deecf9e87ffbd6a62b8ae3c012f9de5cea36d8bc942b4`. The model pack changed only the longship and added the shared oar bank.

Both banks use the hull transform and the same distance-driven phase. They remain in the vessel’s pick range and share their transforms with its cover cue. The packed galley grows from 2,216 to 2,664 triangles, with two additional instances in the existing rigid batch and matching instances when covered. The preview uses the same resting transform.

I reviewed the sail comparisons, four poses, failing cases, two-sided stripe checks, raised and submerged blade picking, supplied 837 renderer passes and build log. Static review only. I did not run tests or measure frame time.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Both new tests failed against the old mesh. The first updated run also hit the figurehead and a stay. Moving the rays to the cloth isolated the seven fabric panels. Fixed test typing, then ran the production build, lint, 837 renderer checks, six browser tests, sixteen match comparisons and four gallery poses. The focused suite passed again with picking on every near blade. All 522 frames of the motion study had advancing or held simulation ticks and distinct images. Outside the ship, shadows, bar and updated portrait, the largest difference seen was one color step in the HUD.

## Round outcome

Approved.
