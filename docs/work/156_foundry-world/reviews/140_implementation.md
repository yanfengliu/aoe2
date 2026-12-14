# Review 140: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/canes111.patch` has SHA-256 `fc3d255711b7fd182beaf1986d09d703ba86ecac87d2d559de65676ac247a76d`.

## Reviewers and coverage

Codex review_whole reviewed the cane shapes, leaf and harvest stages, packing, visible and remembered plant selection, runtime costs and test evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 140, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, patch SHA-256 `fc3d255711b7fd182beaf1986d09d703ba86ecac87d2d559de65676ac247a76d` and all 18 files in manifest SHA-256 `ec45668309c34941095c462d4cc71e4707c592b594af4882187de3a6da194067`. Compared the text changes and both WebP hash pairs against pre111. Generated packs were checked by hash only.

No material findings. Both scales use the same cane centers, fruit positions and quantization bounds. Each harvest stage removes whole fruit meshes from all five bunches while keeping the foliage and pivot fixed. Picking uses the displayed index range. Remembered bushes ignore live density, use the full distant silhouette and remain excluded from picks. The added pack is imported, and the supplied checks cover fruit contact, triangle limits and slot reuse through zoom and fog.

Reviewed the supply, shrub and mine-edge images, 50 matching art hashes, 359 focused and 39 browser passes, and the recorded 12,960 center picks with no misses. Static review only. No tests or generation rerun.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The two new cases failed against the earlier geometry. The rotation sweep found 483 center misses during iteration and zero in the final 12,960 samples. Both zoom levels targeted the bush ahead of the stone after adding the missing branch. The original gather command passed. The final build passed 359 focused tests, 39 browser cases, types, lint, a byte-identical repeat of 50 art files and 14 visual comparisons including four unchanged controls. Repeated the standalone gallery check using the hyphenated variant name.

## Round outcome

Approved.
