# Review 138: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/water110.patch` has SHA-256 `e18cd5f095b049e66e027b880c70178691a2907ad58a24dc8c6e60585b13c348`.

## Reviewers and coverage

Codex review_whole inspected the coastal wind field, wave coupling, visibility, rollback, texture budgets and regression checks.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 138, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and 13 paths in manifest SHA-256 `11761484fc9308b234028220136cc03f14139de7682369338ca9c8854775bbec`. Comparison with pre110 reproduced patch SHA-256 `e18cd5f095b049e66e027b880c70178691a2907ad58a24dc8c6e60585b13c348`.

**F94.** A ship-only presentation loses its hull and pick surface. Call `AoeVoxelWorldRenderer.present([fishingShip], 100)` without overlays, then draw a frame. With no terrain, `aoeDeGroundData.ts:115–127` yields a valid 0×0 ground. `aoeDeGround.ts:162–163,293–295` still exposes an empty chart and `AoeVoxelWorldRenderer.ts:278` passes it to the models. In `seaState.ts:164–184`, clamped empty-array reads yield undefined, so the hull samples, rotations and translation become NaN. Use the existing open-water fallback for a chart with either dimension zero. Cover this with a ship-only renderer test that checks a finite presented body matrix and a successful pick, including after replacing a populated map.

For nonempty charts I found no further material issues in the eight sweeps, unknown-cell filtering, shared bilinear amplitudes, displayed time, texture replacement or rollback. Reviewed the supplied shore images, 161 focused and 33 browser passes, both previous rim failures and the 0.882 software-to-blend cost ratio. Static review only. No tests rerun.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F94 | Ship-only snapshots sample empty charts. | Accepted. Invalid waves affect rendering and picking. | Cover the public renderer case and use open water when no samples exist. |

## Verification

The earlier build failed both shoreline checks, with white marks on 148 and 150 of 160 sample lines. Both passed after the change. Verified 161 focused tests, 33 browser cases and a separate ground-cost run, 18 pairs of captures, type checking, lint and the five-shot 642-frame video. Both versions reached 60 frames per second on an Apple M5 in each order on pier and fleet. This does not cover the missing map case.

## Round outcome

Changes requested for F94.
