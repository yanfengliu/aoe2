# Review 139: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/ship110r.patch` has SHA-256 `a86f3e42979756ba26374df75456102398b8e017a9d89c52229dd47a11642577`.

## Reviewers and coverage

Codex review_whole reviewed the public renderer path, empty charts, hull and hit geometry and the change back to mapped water.

## Reports

### Codex review_whole

**Approved. F94 resolved.** Work 156 round 139, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all four paths in manifest SHA-256 `2f41d7f0e4780e848dcfd9eca4a765a34d4d36ccaaba28898ae0c4f3bc73c43d`. Comparison with pre110r reproduced patch SHA-256 `a86f3e42979756ba26374df75456102398b8e017a9d89c52229dd47a11642577`.

`sampleWaves` now requires two positive dimensions before reading chart bytes. Missing or empty charts produce open-water height and slopes. Replacing a populated map changes chart identity and refreshes the hull. The finite submitted matrix feeds both projected outlines and exact triangle picking.

The supplied red log reproduces both failures. The repaired runs report 163 focused and six browser passes. The renderer regression checks a visible trade cog, finite matrix and nonempty finite selection polygons. I traced the direct point pick and populated-map transition statically. No tests rerun.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F94 | Empty maps invalidated the hull. | Resolved. | Missing cell dimensions now use the open-water spectrum. |

## Verification

Both the numerical sampler and the public renderer tests failed before the fix. Verified 163 focused cases, six browser cases, types and lint. Three reference images were byte identical, with the software capture changing only in a 30 by 7 area inside the bottom interface.

## Round outcome

Approved.
