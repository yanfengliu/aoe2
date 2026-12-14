# Review 170: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/riders141.patch` has SHA-256 `f2e342e0a29c7d2e369aff930bea964502f6f38db69670c9bff67fa47c5be304`.

## Reviewers and coverage

Codex review_whole checked roster splits, garment and attachment motion, material and weight handling, repeatable generation, civilian compatibility and replay isolation.

## Reports

### Codex review_whole

**Approved.** Work 156 round 170, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 27 files and manifest SHA-256 `0c4e57044b0230711fe7ebcafc83d32d165c89f4b1054fecc7765fbb0a9bc4a8`. Comparing pre141 with those files reproduced patch SHA-256 `f2e342e0a29c7d2e369aff930bea964502f6f38db69670c9bff67fa47c5be304`.

No material findings. Only lancer and rider changed among the previous 34 actors. Horseman and camelRider are new. Both Skirmisher ranks remain on foot. Knight, Light Cavalry and Camel retain the original riding tracks, sockets and saddle anchors. The mounted stride still comes from the mount. Both detail levels keep valid joint indices, sole supports and consistent material boundaries. The civilian importer preserves weight order on ties, and the two packs containing all three civilians are byte-identical. No new replay state.

Static review only. I checked the riding frame and both game captures. The revised tests require coat coverage across both sides of the chest, the intended finishes and distinct accessories. Supplied logs show 18 initial failures, two intermediate fit failures, 723 focused passes, 66 browser passes and 60 matching bake entries. The paired samples held near 60 fps. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Eighteen checks failed before the split. The rebuilt library retained 172 identical models, replaced two and gained two. Matched 39 frame pairs, repeated the build and verified 60 files. Passed 723 focused tests, 66 browser tests, TypeScript and lint. The close camera held 60 FPS. The eight-player save gave 59.0 twice before and 59.0 and 59.1 after. Short runs cannot exclude transient slowdowns.

## Round outcome

Approved.
