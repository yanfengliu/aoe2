# Review 97: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/mines72.patch` has SHA-256 `c225dedf95f31ae97ff0fa4d80340fbe536d222fc588f88e35d6bd70693528a9`.

## Reviewers and coverage

Codex review_whole checked the mineral meshes and their materials, position-based mapping, fitting and picking.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 97, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all sixteen files in manifest SHA-256 `d356a2f100e5ab34c2a1e5e1f4b70752b083f77fee9e49174e8567eb069363be`. Comparison against pre72 including binary hashes reproduced patch SHA-256 `c225dedf95f31ae97ff0fa4d80340fbe536d222fc588f88e35d6bd70693528a9`.

No material findings. Across both baked packs only the mineral models changed. Selection, fog and replacement preserve coordinate-based variation. The visible meshes and shadow shapes share the same fit, and live picking uses the submitted geometry. The comparison shows bare grass between distinct stone profiles and exposed gold. Source credits include the quartz and quarry recipes.

Regression tests cover two-by-two groups, pigment, low faces, triangle counts and core picks across 100 positions per mineral. Supplied logs show 24 matching generated files, 831 unit and 53 browser passes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

831 unit tests and 53 browser tests passed. The second build reproduced all 24 files. Fourteen screenshot pairs preserved minimaps and restricted the changes to the deposits and their shadows.

## Round outcome

Approved.
