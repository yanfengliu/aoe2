# Review 182: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/merchant150.patch` has SHA-256 `bce567bd9923992940cd4b1e0eff7682b906f45de95a1f14568b877cb0a403c9`.

## Reviewers and coverage

Codex review_whole checked the horse and wagon as one selection, moving harness and hooves, surface assignments, contact with the ground, building placement, preview integrity, replay scope and performance.

## Reports

### Codex review_whole

**Approved.** Work 156 round 182, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 37 files and manifest SHA-256 `46d5fe1516417033248a0b63d02129712346dc1d9b806b5506ef493a7f37282b`. Comparing pre150 with those files and WebP hashes reproduced patch SHA-256 `bce567bd9923992940cd4b1e0eff7682b906f45de95a1f14568b877cb0a403c9`.

No material findings. Only the cart changed among existing packed models. The dray uses 26 joints and 10,518 close or 3,313 field triangles. Both levels retain all 102 fixed hitch vertices. Two hoof cycles match one wheel turn, and the same offsets place horse and cart in the game, shadows and Nomad scene. The posed horse and three rigid parts share one hit record and cover state. The body diagnostic remains on the cart. Building placement preserves tint, sails, fire, reflection and preview behavior. Simulation and replay data are untouched.

Static review only. I inspected the four supplied comparisons. The shared WebP can shift neighboring portrait pixels slightly. Supplied logs show three initial failures, 922 focused and 86 browser passes, 60 matching bake entries, a clean local preview check, all nine scenes matching in both orders and stable paired frame rates. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Three initial failures. 178 models unchanged. Only the cart and dray changed. All 60 repeat bake checks and 21 preview outputs matched. All scenes matched in reverse order. 29 screenshot pairs, 14 unchanged, 922 focused checks, 86 browser cases, TypeScript and lint passed. The changes on other selections were confined to icons in the re-encoded WebP. Close views held 60 FPS. The large village measured 59.0 to 59.2 FPS.

## Round outcome

Approved.
