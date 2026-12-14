# Review 157: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/plumage128.patch` has SHA-256 `eb4d8011804c04f1a1d9c12e9ca3fd115ea3d4912f2da1708628e017d1768421`.

## Reviewers and coverage

Codex review_whole inspected 3d-maker ornament extraction, rank and role assignments, missing hand prop, mesh budgets, both levels of detail, attachments, masks and test coverage.

## Reports

### Codex review_whole

**Approved.** Work 156 round 157, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 13 paths and manifest SHA-256 `603badb3499ba7e90ae35081c015843c76c908ff53320124410cc26f44514862`. The comparison with pre128 reproduced patch SHA-256 `eb4d8011804c04f1a1d9c12e9ca3fd115ea3d4912f2da1708628e017d1768421`.

No material findings. Six of 32 packed models changed. I traced the costume and promotion choices, including the separate fan and shoulder flag, and the Long Swordsman’s hand attachment through both pose and draw paths. The four reduced props retain the original dye levels and dimensions within 0.005 m. The largest has 3,840 close and 1,228 field triangles. The supplied head, court, rider and profile images support the fitted positions.

Static review only. The contact test checks both body levels against the full attachment. I also checked the packed field supports, with the largest nearest replacement displacement under 0.015 m. Supplied records show 52 matching outputs, 430 focused passes and 66 browser passes. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The repeated art build was byte-identical across 52 outputs. All 430 focused tests and 66 Chromium tests passed, as did TypeScript and lint. Compared 53 capture pairs, including close and distant views and software rendering. Fifteen controls matched exactly. The 114-pixel lower farm icon variation in the construction scene reproduced the earlier two states. The remaining differences follow the affected units. Close pairs held 60 fps and village pairs ran at 58.8–59.2 before and 59.2 after. All 198 frames of the march decoded successfully.

## Round outcome

Approved.
