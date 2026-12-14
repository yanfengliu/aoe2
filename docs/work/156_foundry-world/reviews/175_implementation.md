# Review 175: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/saddle145.patch` has SHA-256 `a74e10babc3581d4fff9f370656c7c60800f7977ed9b37dbd6408da8f1913297`.

## Reviewers and coverage

Codex review_whole checked the new horses, cinch, saddle, mane and ear geometry, budgets, player dye, rig, picking and repeat build. Rein placement is tracked separately.

## Reports

### Codex review_whole

**Approved.** Work 156 round 175, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all eight files and manifest SHA-256 `d76b0263727770cb4f341b11cf2703736db7ebd3eda94cb480a58cde477d550a`. Comparing pre145 with those files reproduced patch SHA-256 `a74e10babc3581d4fff9f370656c7c60800f7977ed9b37dbd6408da8f1913297`.

No material findings. Only horse and barded changed. The blanket and cinch follow the same spine joint. Layered manes and turned ears retain the existing rig and saddle anchors. Player dye remains confined to cloth. Both detail levels use valid indices and joint ranges with consistent finishes. The dun uses 10,422 and 3,204 triangles, the chestnut 11,898 and 3,677. Picking continues to read the posed draw geometry.

Static review only. I inspected the trot sample and paired game views. The new 40 sightlines cover both sides of the full meshes in bind pose. Both cases initially failed. Supplied logs show 730 focused and 66 browser passes, 60 matching bake entries and stable paired frame rates. I ran no tests or benchmarks. Hand contact with reins is outside this round.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The 40 side views initially caught the exposed cinch on both horses. Only two models changed out of 176. All 60 outputs repeated, 32 matched pairs with five identical controls, 730 focused checks, 66 browser cases, TypeScript and lint passed. Both versions ran at 60 FPS close up. Village view ran at 59.0 FPS before and 59.1 to 59.2 after.

## Round outcome

Approved.
