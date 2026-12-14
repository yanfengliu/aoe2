# Review 159: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/caravan130.patch` has SHA-256 `d424d0c3488133fe1a73f06dc6bc53a4696b4599cacabb3b97219c957b43065d`.

## Reviewers and coverage

Codex review_whole checked the two mount rebuilds, stride, socket transforms, mesh reductions, hardware limits and tests.

## Reports

### Codex review_whole

**Approved.** Work 156 round 159, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 20 paths and manifest SHA-256 `bad00b6945200381e972c3ac9ef4f4d229a00b623e4feafc72f61205e2ace4f2`. Comparing pre130 with those files reproduced patch SHA-256 `d424d0c3488133fe1a73f06dc6bc53a4696b4599cacabb3b97219c957b43065d`.

No material findings. Only the camel and elephant models changed in the packs. All four mounts now supply saddle data and every current rider has seated anchors. The same scale drives distance and rendering. The renderer adjusts the fittings before copying the covered mount, then records both bodies for picking. The retired blanket generator has no remaining callers.

The camel uses 29 joints and 10,967 full or 3,482 field triangles. The elephant uses all 32 joints and 11,826 or 3,761 triangles. Both retain the metal stirrups and rein ends at field detail. The elephant drops the small gold studs. Material ranges are unambiguous and dye stays on cloth. The revised livery test measures the dominant joint and requires dyed fabric beneath the leather saddle across 39 full-detail hump samples.

Static review only. I inspected the supplied mount views and records of 53 matching bake entries, 460 focused passes and 66 browser passes. Paired scenes retained draw counts. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

460 focused tests and 66 browser tests passed. TypeScript, lint, build and pack checks passed. In 57 before and after pairs, 35 changed only around the replaced mounts and their riders. The other 22 control views matched exactly. Two runs in each order held 60 fps in the close scene and 59 to 59.2 fps in the village. Examined frame samples across an 8.2 second motion study.

## Round outcome

Approved.
