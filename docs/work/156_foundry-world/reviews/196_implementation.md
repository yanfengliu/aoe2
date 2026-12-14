# Review 196: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/crop163.patch` has SHA-256 `1e259a2892367957043279c7de8234f3e2ba15b74e9a802e273ddeb93497963a`.

## Reviewers and coverage

Codex review_whole checked resource projection, replay, fog, spacing, cache keys, index offsets and ownership at both distances and through automatic reseeding.

## Reports

### Codex review_whole

**Approved.** Work 156 round 196, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, 24 files and manifest SHA-256 `a25912887d5e4c992508a1e023ac5ade48e6c54b1f5e8830407d496943a51b93`. Comparing pre163 with the files and WebP hashes reproduced patch SHA-256 `1e259a2892367957043279c7de8234f3e2ba15b74e9a802e273ddeb93497963a`.

No material findings. Live rows use remaining food and current capacity, including zero and same-ID reseeds. Memory omits the count and draws a full plot. Only visible completed neighbors of the same owner affect scarecrow placement. No save or simulation mutation was added. All 32 packed slices have contiguous, in-range indices after rebasing and retain a dyed stake. Picking reads the selected geometry. Full meshes use 4,293 and 11,795 triangles. Software shadows still approximate the whole plot with the building hull.

Static review of sources, packed data, captures and logs only. Evidence includes five initial failures, 1,089 unit and 70 browser passes, 64 matching bake entries and nine scenes stable across export orders. The new tests include camera-only changes on a paused frame and fog after loading. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Five tests failed against the previous full fields, including all three simulation cases. Revising the edge check to allow leaning leaves still caught absent stubble and duplicate scarecrows. All 1,089 targeted tests and 70 browser checks passed. Types, lint, the repeat bake, previews and both render orders passed. Five of 19 screenshot pairs were identical, and changes in the others cover fields, their shade, portraits and previews. Farm was the only change among 181 models. Both close runs held 60 fps and villages measured 58.8–59.0. The fallback ground shadow still uses an approximate whole plot.

## Round outcome

Approved.
