# Review 132: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/surfaces103.patch` has SHA-256 `deb4f090a7e46aa8bfc30a51da190297f50d9fda2a2b4bee881aad2f9c573871`.

## Reviewers and coverage

Codex review_whole checked the single texture, daylight shader, receivers, picking, fog, cost and budgets.

## Reports

### Codex review_whole

**Approved.** Work 156 round 132, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 13 paths in manifest SHA-256 `32f819c1a82a2dea40c92a6a9e4332afd99264a0522ed6240756e0ebc4fe9aec`. Comparison with pre103 reproduced patch SHA-256 `deb4f090a7e46aa8bfc30a51da190297f50d9fda2a2b4bee881aad2f9c573871`.

No material findings. Each WorldModels instance owns and disposes one mipmapped texture, with deterministic CPU data reused across instances. Opaque actors, scenery and rigid units share it and receive the existing sun map. Bind positions drive the finish. Posed geometry and pick ranges remain intact. Static fog memory, previews, cover silhouettes and effects stay separate. The browser budget checks one additional texture.

Reviewed the before/after captures and supplied logs showing 142 focused and 61 browser passes. Paired runs held 60 FPS close up and 59–59.2 FPS in the village. Static review only. I ran no tests or benchmarks.

Integration dependency. The offline portrait and facade renderer also instantiates WorldModels. The coordinator confirmed that the next art bake will refresh portraits, team overlays and facades and check image quality and size. That export is outside this patch.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The pavement check failed before the material fix. 142 focused checks and 61 browser tests passed, along with type checking and lint. 19 camera comparisons include a zero-difference fog control. Paired M5 runs held 60 and 59.2 FPS on the two saved games. Regenerate portraits, facades and team layers during the wildlife bake.

## Round outcome

Approved.
