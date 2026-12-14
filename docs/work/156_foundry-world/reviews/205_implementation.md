# Review 205: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/proportions170.patch` has SHA-256 `84a727dd3c773dc4461c812ca8a2b995926f464c2c6c5a3a9612d7e58f838f7b`.

## Reviewers and coverage

Codex review_whole checked the shared scale, packed clearances, locomotion and contacts, selection and preview framing.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 205, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 35 paths in manifest SHA-256 `7ec4d1bb3928c212d8167d041af6c912b72e214aee49edaf8b2bfcb6d9b22293`. Comparing pre170 with the working files and WebP hashes reproduced patch SHA-256 `84a727dd3c773dc4461c812ca8a2b995926f464c2c6c5a3a9612d7e58f838f7b`.

**F104. Two western house doorways still fall short.** `src/game/content/buildingAppearance.ts:48` selects both croft and gable. At the shared 1.95-tile height in `src/rendering/foundry/buildingShape.ts:80,131`, the packed 3d-maker CabinDoor and OakDoor panels measure 0.531 and 0.515 tile from sill to top. Their dark 0x322523 recesses measure 0.519 and 0.503. The standing farmer measures 0.583, so neither meets the clearance rule in `design/spec-final.md:2134`. Fit the portals in `scripts/foundry/dwellings.mjs:79,90` or adjust these variants individually. Check both openings after placement. `tests/rendering/modelScale.test.ts:84–86` checks only the croft's total height.

No further material findings in gait, tack, contact, meters, live picking or icon framing. The four packed town openings measured 0.653–0.674 tile. Supplied logs show 1,679 unit passes, 139 browser passes and three failures followed by four focused passes. Static review of code, packed data, captures and logs only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F104 | The croft and gable doors still fall short of an adult. | Accepted. The silhouette ratio alone did not check each threshold. | Fit both doorways and check the packed openings in round 206. |

## Verification

All four new scale checks initially failed, then 1,679 checks passed across rendering and input. 139 browser checks passed directly and three measured the previous radius or stature. Remeasured the shoulder band and crossing across twelve frames, then all four affected checks passed. TypeScript and lint passed. In 35 matched views the sea and distant land controls stayed identical. Both builds reached 60 fps at 2.4 and 59.2 at 1.2.

## Round outcome

Repair F104 before acceptance.
