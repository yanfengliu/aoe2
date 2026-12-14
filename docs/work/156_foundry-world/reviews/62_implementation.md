# Review 62: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/wakes44b.patch` has SHA-256 `3576d420e7774a2dbe624d968c005247d3a82c29aeb2591453814dd985c09740`.

## Reviewers and coverage

Codex review_whole rechecked F72 only.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 62, R10. F72 resolved. Both supplied hashes matched. Reconstructing all four files from pre44b reproduced patch SHA-256 `3576d420e7774a2dbe624d968c005247d3a82c29aeb2591453814dd985c09740`.

The water mask, shroud origin and uploaded anchor now use the same Float32 coordinates on both axes. The regression tests cover either axis and both together, plus the pixel comparison against the exact integer position. The supplied browser failure of 3,953 shifted pixels cleared. The native and software sweeps both recorded zero mismatches across 256 trials each. The 80 border samples belong to the full-water reference image. Static recheck only. I did not run tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F72 | Rounding shifts the water and fog clip masks. | Fixed. | Unit and browser regressions cover the rounding boundary. |

## Verification

Three additional CPU cases failed before the fix, and the browser measured 3,953 changed pixels at the same rendered location. All 11 focused cases, both browser paths, lint and the production build passed. Across 256 boundary combinations on each renderer the disagreement fell to zero.

## Round outcome

Approved.
