# Review 74: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/layout53.patch` has SHA-256 `832e558f38503144d2f76072b8257bd382d23b8a1b70afbb16bf022c3d86241f`.

## Reviewers and coverage

Codex review_whole checked the compact build grids and menu sizing, keyboard behavior, stylesheet split and their browser coverage.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 74, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All 12 files matched manifest SHA-256 `1b04ee5ce1c543bca99229bb48710aa9bbd6ca07fe6dcd66b896185d214286e9`. Comparing against pre53 reproduced patch SHA-256 `832e558f38503144d2f76072b8257bd382d23b8a1b70afbb16bf022c3d86241f`.

**F77. Group construction still clips the last row.** At 800×600 select two owned Imperial villagers. Both build pages still apply (`src/game/simulation/bridge/selectionStateOps.ts:232`). The group uses portraits without the single-unit badge (`src/ui/hud/selectionPanel/render.ts:70`), so `src/hudAtelier.css:406` skips side-by-side placement. The full-width group summary reserves 70px plus 10px padding and borders, followed by a 6px gap and a three-row deck of 140px plus 10px. This requires at least 236px in the 204px band (`src/hudCommandPanel.css:164,762,798`, `src/hudAtelier.css:466`). The bottom tiles extend roughly 29px below the visible interior. Keep the group palette visible and check a pair and a full group on both tabs and during placement at 800 and 1120px. The Imperial case at `tests/browser/command-deck-fits.spec.ts:166` selects just one villager.

The CSS split preserves import order. Menu dimensions match the guidance and supplied browser evidence, including the 498px and 544px panels at heights 600 and 644. All 51 supplied single-villager measurements across 16 sizes show at least 6px clearance and no scrolling. Static review of source, captures and logs only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F77 | A group of builders can still lose its last row. | Accepted. The compact two-column rule targets a single badge. | Exercise pairs and the selection limit on both pages and during placement. |

## Verification

The new villager and menu checks reproduced the clipping before the repair. The 13 affected browser suites passed all 129 cases. The 51 single-builder measurements checked 16 distinct window sizes. The compact menu measured 498px at 600px window height and the regular one 544px at 644px and above. Lint on the edited entry point and original test changes passed.

## Round outcome

Single-builder and menu changes checked. Recheck F77 on its own.
