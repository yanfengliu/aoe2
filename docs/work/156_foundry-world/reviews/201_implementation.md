# Review 201: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/brick167.patch` has SHA-256 `7c008537c8f9a217245682a5810a5c586445ca319461e07e1f016a29df6c088d`.

## Reviewers and coverage

Codex review_whole checked the forge brick assignment across five swatches, the decoded mesh test and regenerated icons.

## Reports

### Codex review_whole

**Approved. F102 resolved.** Work 156 round 201, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all three files and manifest SHA-256 `35020572ea3764fa013fe948bb4fcd3386a888c2a67d83df10c5cba1dfbfbf1e`. Comparing pre167p with the sources and portrait hashes reproduced patch SHA-256 `7c008537c8f9a217245682a5810a5c586445ca319461e07e1f016a29df6c088d`.

All five forge brick pigments now resolve to stone ahead of the timber fallback. Their 704 vertices carry no team dye, and none of the five shades occurs on the range or workshop. The regression checks every decoded pigment independently of its assigned finish. It caught all 560 incorrect vertices before the fix. Both renderer comparisons show the corrected grain.

The preview check caught the stale atlas and passed after regeneration. The supplied raw comparison isolates 140 pixels to blacksmith tile 103 with no team mask change, before lossy WebP encoding. Logs show 32 focused, 1,221 unit and 70 browser passes. Bounded static recheck only. I ran no tests or exports.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F102 | Four brick variants picked up grain and sheen. | Confirmed, repaired and verified. | Restrict all five brick shades to the forge and use the stone finish. |

## Verification

The swatch test failed on 560 vertices before repair. The 32 focused tests passed after the change. Preview checks caught a stale portrait, which was re-rendered and verified. All 1,221 targeted tests, 70 browser tests, types and focused lint passed. Of the 34 paired views, 19 were identical. The remaining differences were the chimney plus portrait compression and panel edge variation. Before encoding only 140 pixels of blacksmith tile 103 changed. The measured team mask was identical. The original 520 KB WebP encoding stays. A lossless base sheet measured 1.61 MB.

## Round outcome

Approved.
