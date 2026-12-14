# Review 158: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/horses129.patch` has SHA-256 `904fecedab78e7450db8129de892501c17aa2d7844d7b79ab0c7928b2a8ee683`.

## Reviewers and coverage

Codex review_whole inspected the horse anatomy, three moving tack joints, saddle and shadow placement, clip selection, measured stride, simplification and material ranges, occlusion and test evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 158, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 30 paths and manifest SHA-256 `872269b96a7122e1342802e4355551f352784ea03eaad344934025d9af3a1503`. Comparing pre129 with those files reproduced patch SHA-256 `904fecedab78e7450db8129de892501c17aa2d7844d7b79ab0c7928b2a8ee683`.

No material findings. The stride change applies to horse riders and excludes wagons. All current horse riders have seated anchors. Both 27-joint mounts retain every terminal fitting vertex at field detail. The three added joints match the spine in every baked idle and run frame before adjustment. The renderer applies the adjustments before copying the covered horse, then submits the rider and records both poses for picking. Material ranges cover both meshes without conflicts. Team dye stays on cloth. Full and field triangle counts are 9,858 and 3,120 for the dun, 11,334 and 3,601 for the chestnut.

Static review only. I inspected the contact and riding views, stride and fitting tests, 53 matching bake entries, 447 focused passes and 66 browser passes. Paired timings show unchanged draw counts and about 59–60 fps in the two sampled scenes. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Repeated all 53 generated files with identical hashes. All 447 focused tests and 66 Chromium tests passed along with TypeScript and lint. Inspected 60 paired captures. Eight controls matched exactly and differences in the opening views were confined to the scout and horse. The close comparison held 60 fps throughout. The village ran at 59.0–59.2 before and 59.2 after. All 198 frames of the low-camera run decoded. Both drawn meshes kept planted slip below 0.035 tile for the five tested profiles.

## Round outcome

Approved.
