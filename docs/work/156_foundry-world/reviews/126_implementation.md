# Review 126: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/grove99.patch` has SHA-256 `74aa3e88a17380596c63b5162177e819afdd60541fadc6522a57e79a2a09362a`.

## Reviewers and coverage

Codex review_whole independently checked the woodland models and camera thresholds, zoomed selection, shadow invalidation, packing and repeatability.

## Reports

### Codex review_whole

**Approved for the zoom foundation.** Work 156 round 126, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 30 files in manifest SHA-256 `096252c03f9bc9e9e67bf8ee1429f31955ffc9ba3982352d40382242a6800f78`. Pre99 comparison including WebP hashes reproduced patch SHA-256 `74aa3e88a17380596c63b5162177e819afdd60541fadc6522a57e79a2a09362a`.

No material findings. Only eight trees changed among 65 landscape IDs. Each full index count matches the baked mesh, with at most 2,064 triangles. Roots and branches share the same positions at both levels. Camera zoom refreshes paused models and sun shadows together. Picking reads the active geometry. Reflections retain the lighter crown. The repeat bake matches.

Supplied logs show 78 focused and 39 browser passes, including 1,024 tree probes per zoom in the focused suite. Verified 2.4× runs measured 46.5–51.6 FPS with extra detail and 56.1–60 FPS in controls. The build passed with a 1,940.70 kB settlements warning. Static review only. I ran no tests or benchmarks. Individual leaf construction remains separate.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

78 focused tests, 39 Chromium checks and a second bake passed. The opening model set averages 624 triangles per tree. Separate checks across all 1,024 cells at 1.2× and 2.4× found no missed hits. Paired runs verified the camera values three times. The late-game view slowed to 46.5–51.6 FPS at close zoom. Recheck after the individual branch and leaf models.

## Round outcome

Approved.
