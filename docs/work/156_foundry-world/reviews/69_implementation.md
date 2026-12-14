# Review 69: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/memory50.patch` has SHA-256 `b285332807c63764a6316597057bcb034e63dc8dcc682da9ceca9283a83474e1`.

## Reviewers and coverage

Codex review_whole checked the WebGL passes, lifecycle, cover, performance, and hit eligibility.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 69, R10. No material findings. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and all five manifest entries matched. Diffing the files against pre50 reproduced patch SHA-256 `b285332807c63764a6316597057bcb034e63dc8dcc682da9ceca9283a83474e1`.

Three prepares batch ranges and camera matrices before the material hook. Both draws use the same program and geometry. The depth material writes neither colour nor stencil and follows the colour material’s disposal. The ink normal override bypasses the hook. Memory remains outside hit surfaces and live cover candidates. The extra pass is included in the triangle estimate. As expected with depth writes, later transparent geometry can be clipped behind a remembered surface.

Static review only. The castle comparison shows muted roofs without visible interior beams. Of 12 pairs, field and watch matched byte-for-byte. The supplied logs show 838 renderer and 20 browser checks passing. All three M5 samples held 16.7 ms median frames, with some variation in callback cost. I ran no gates or GPU experiments.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | Later translucent geometry can be clipped behind remembered surfaces. | Accepted for solid objects. | Preserve independent cover eligibility for live units and verify both art styles. |

## Verification

The depth assertion failed on the old material. The 838 rendering tests, 20 browser checks, lint and build passed. Twelve capture pairs show the difference over remembered areas. The visible house and opening group were pixel-identical. Seven-second 1600 × 900 browser samples on M5 at 1.7× measured 60, 58.9 and 59.7 FPS with 16.7 ms median intervals. Before the change they measured 60, 52 and 59.1. Background load differed, so these are playability checks.

## Round outcome

Approved.
