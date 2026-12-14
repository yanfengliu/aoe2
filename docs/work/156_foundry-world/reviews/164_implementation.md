# Review 164: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/fittings135.patch` has SHA-256 `660f0237d47d1eb455648ea3532b5a4d7aeca1aecfd2e755cbfde2114bfcad64`.

## Reviewers and coverage

Codex review_whole checked moving sockets, finishes, cases, roster identity and retained geometry in the frozen costume changes.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 164, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 15 paths and manifest SHA-256 `4c808fde0071cc62e18b86882616c502748600e19773d5c6fe22cc7c42ea358c`. Comparing pre135 with those files reproduced patch SHA-256 `660f0237d47d1eb455648ea3532b5a4d7aeca1aecfd2e755cbfde2114bfcad64`.

**F95.** Both Chu Ko Nu ranks wear two cases at both distances, contrary to `design/spec-final.md:2133`. Their bolt-magazine profiles select marksman (`src/rendering/foundry/modelSelection.ts:123`). The donor at `scripts/foundry/actors.mjs:55` has its own garment-quiver. Line 109 excludes it only on archer. I matched all 112 donor triangles within 0.1 mm in the marksman body prefix shared by both levels. The separate back case at `src/rendering/foundry/outfit.ts:184` now also reaches the elite rank, which previously got only a promotion banner in that branch. The fixed hip case below the back case is visible on the third character in `back135f.png`. The proximity check at `tests/rendering/ornaments.test.ts:352` can pass with both present. Ensure each rank has one case, preserve the other marksman profiles and their visual distinctions, and check for fixed geometry as well as separate instances.

No other material findings on palm alignment, fittings, studio attribution or finishes. Static inspection only. Supplied logs show 56 matching bake entries, 598 focused passes and 66 browser passes. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F95 | Both Chu Ko Nu ranks retain the 112 triangle hip case under the new back attachment. | Accepted. The marksman body is shared across profiles. | Remove its fixed copy, fit a single separate case per profile and test both ranks and both distances. |

## Verification

The initial new coverage failed 23 cases, and the roster check caught a silhouette shared by the Longbowman and Archer. The revised clothing, trim and palm positions passed 598 focused and 66 browser tests, TypeScript, lint, build and 56 repeated outputs. Compared 70 paired views including 14 unchanged controls. Rendered a 198 frame motion study and inspected decoded sample frames. Both runs in each order held 60 fps close and 58.9 to 59.2 fps in the village. Independent inspection then found the remaining fixed case.

## Round outcome

Changes requested for F95.
