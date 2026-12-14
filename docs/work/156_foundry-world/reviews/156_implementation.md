# Review 156: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/surcoats127.patch` has SHA-256 `04e951e2fa2849e2a0db17af00c4f2abd45d05861cbd2d2d9c88dfe5c17480b9`.

## Reviewers and coverage

Codex review_whole checked the three bodies, palette and fitting, prop boundaries, movement, performance and model budget.

## Reports

### Codex review_whole

**Approved.** Work 156 round 156, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 15 paths and manifest SHA-256 `ea390ad981d4057c88a3d50ace21f21c5beb308ead62ba443fa884ba56814d5b`. Comparing pre127 with those files reproduced patch SHA-256 `04e951e2fa2849e2a0db17af00c4f2abd45d05861cbd2d2d9c88dfe5c17480b9`.

No material findings. Only knight, veteran and templar changed in the two packs. Their rigs match pre127 and both draw levels retain the same body geometry and sole supports. Shared seam positions have matching joint bindings. I found no collapsed body faces, conflicting finish tags or team dye outside the cloth on these bodies. The dress, riding, stride and turn samples show the thigh panels separating as intended. Full models peak at 11,832 triangles against the 12,000 limit, field models at 6,763. Paired village draws stayed at 488 with about 1.2% more triangles.

Static review only. Supplied evidence records 52 matching outputs, 410 focused passes and 66 browser passes. The existing Long Swordsman prop gap is separate. The coordinator traced the HUD edge variation to prior builds. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Rebaking reproduced the 52 outputs. 410 focused and 66 browser tests, type checks and targeted lint passed. Compared 33 scene pairs on both rendering paths. The bottom edge of the farm icon alternated between two existing rasterizations, 114 pixels in a strip seven pixels high. The HUD sheets had identical checksums and comparing build126-after to build127-after showed no pixel changes anywhere. The village ran at 59.0–59.2 FPS with 488 draws, the close view at 60. Confirmed the existing empty hand on the Long Swordsman for the attachment follow-up.

## Round outcome

Approved.
