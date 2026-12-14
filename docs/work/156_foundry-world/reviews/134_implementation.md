# Review 134: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/lamb105.patch` has SHA-256 `e84a1ace00b5ad777543385aa65b02de585f4bcd7c7206710570144dbc12b201`.

## Reviewers and coverage

Codex review_whole checked pole closure, sheep posture, collar, actor surface normals and lighting.

## Reports

### Codex review_whole

**Approved.** Work 156 round 134, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 31 paths in manifest SHA-256 `dd5db604015cac3e37fd6f6d268e046f9ecb4d93e032832f7a307e4f5c469a60`. Comparison with pre105 including WebP hashes reproduced patch SHA-256 `e84a1ace00b5ad777543385aa65b02de585f4bcd7c7206710570144dbc12b201`.

No material findings. Only lit actor batches add packed normals. Live and portrait rendering rotate them with the same joint weights and exclude translation. Map art shades CPU-posed geometry once. The fitted collar uses the shoulder binding, and the cloned walk changes only the sheep's movement clip. Pole changes remove all 264 collapsed boar triangles. Neither updated model has repeated-index faces.

All 44 repeat-bake hashes matched. Reviewed the paired captures and supplied logs showing the original failures, 161 focused passes and 37 browser passes. Both builds reached 60 FPS close up, and the new village runs reached 58.6–59.2 FPS. Both benchmark saves contain zero sheep resources. They leave the additional 8,812 triangles per sheep unmeasured in a flock. Static review only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The new tests reproduced missing pose normals, an unfitted collar and raised walking muzzle. All 161 focused and 37 browser tests passed. The 17 views changed only actors, their projections, portraits and cover. Fog and docks stayed identical. Eight M5 runs held 60 FPS close and 58.6–59.2 FPS in the village, with no sheep in those saves. The earlier village comparison was 59–59.2 FPS.

## Round outcome

Approved.
