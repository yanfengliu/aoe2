# Review 136: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/heads107.patch` has SHA-256 `334fdd5262a4f11a10e14b3843dc6a3cd702a9b608b269620b210d45bba96781`.

## Reviewers and coverage

Codex review_whole checked actor geometry, packing, material and rig integrity, camera and picking behaviour, the meshoptimizer pin and local evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 136, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 41 paths in manifest SHA-256 `229e44b92cffa2c822a42c65ab40e12b8eb057f2f84a02696f4c104212a07ed2`. Reconstructing the patch against pre107 including WebP hashes reproduced `334fdd5262a4f11a10e14b3843dc6a3cd702a9b608b269620b210d45bba96781`.

No material findings. The 26 rigs retain identical clips and sockets. All 15 exposed faces keep both pupils in the reduced geometry. The three closed helms remain unchanged. I checked the bust and eight-color hat images, the offline-only meshoptimizer 1.1.1 pin, compact index ranges for the 15 faces and four animals, and how picking reads the active posed triangles. Actors and their silhouettes switch together. Paused sun shadows currently refresh at 1.86× because that boundary also occurs in TreeDetail. Keep those thresholds aligned if either changes.

The supplied logs show 196 focused and 37 browser passes. The 1.2× village comparison reduced submitted model triangles from 3,807,306 to 2,407,332 at 59–59.2 FPS. Counts matched at 2.4×. Those comparisons measure automatic detail against the new full models. Static review only. No tests or benchmarks rerun.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The original models failed the new face and distance cases. After fixing a dye seam on the crown, 196 focused tests and 37 browser checks passed, including the original opening triangle limit. TypeScript, targeted lint and a second deterministic bake passed. At 1.2× the eight-player scene fell from 3,807,306 model triangles to 2,407,332, running at 59.0–59.2 FPS in both orders on M5. Paired close views retained 1,076,262 triangles and 60 FPS. The CPU renderer measured 4.1–4.2 then 4.4 FPS in the large scene. The actor threshold currently coincides with the tree change that refreshes paused shadows. Keep both in sync.

## Round outcome

Approved.
