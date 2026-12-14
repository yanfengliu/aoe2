# Review 191: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/market159.patch` has SHA-256 `ecf86d352c11d576eef33c70aeeef23690d44dc311dd48702b7f30b9c0b06e09`.

## Reviewers and coverage

Codex review_whole checked the armillary sphere and fittings, arch and gate passage, canopy seams, team markings, recipe use, building bounds and bake outputs.

## Reports

### Codex review_whole

**Approved.** Work 156 round 191, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 26 paths and manifest SHA-256 `da6863f29210c24bb262ff3435ca1d072f885105ad66a4e199cb5527feb77b6b`. Comparing pre159 with the current files and WebP hashes reproduced patch SHA-256 `ecf86d352c11d576eef33c70aeeef23690d44dc311dd48702b7f30b9c0b06e09`.

No material findings. Only the market, barracks and university changed in the affected model packs. They retain their bounds and ground contact with 8,992, 9,822 and 9,262 triangles respectively. The packed canopy has 1,536 double-sided triangles with open edges confined to the ridge cap and fringe. Canvas, timber, brass and owner colors survive packing. The supplied views and ray checks support the open barracks arch and daylight between the sundial rings. The adapted sources are credited.

Static review only. Logs show four initial failures, 989 unit and 65 browser passes, 63 matching bake entries and nine scenes stable across export orders. Paired rates held steady in the sampled scenes. They do not establish cost in a dense cluster of these buildings. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
No material findings. The frame rate comparison covers a normal village. A dense cluster of the three landmark types remains to be timed separately.

## Verification

All four geometry cases failed on the original buildings. 989 tests and 65 browser checks passed, along with types and lint. Two bakes matched. Matched captures on both rasterisers and fresh illustrations confirm the three intended models. The other 177 are unchanged. The close view held 60 FPS. The village changed from 59.0 and 59.2 to 59.2 in both passes.

## Round outcome

Approved.
