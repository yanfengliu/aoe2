# Review 75: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/builders53g.patch` has SHA-256 `a75b68a058ea52bcb21e04fa13a479dc4516cf013198a7c0be882dc87c8947c5`.

## Reviewers and coverage

Codex review_whole checked F77 against the new builder fixture, portrait grid and browser checks.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F77 resolved.** Work 156 round 75, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All ten files matched manifest SHA-256 `272e3f209236dd8abf447c2acef3f760852439bcbb9e5b566370c43754c40a0a`. Comparing with pre53g reproduced patch SHA-256 `a75b68a058ea52bcb21e04fa13a479dc4516cf013198a7c0be882dc87c8947c5`.

The compact layout now recognizes a build menu independently of the single-unit badge. Its portrait grid fits beside the deck, with 200px of usable space at 640px and a fixed command origin. The browser fixture checks 2, 30 and 60 villagers on both pages and during placement, including panel overflow, tab stability and portrait hit targets.

Before the repair 24 of 36 supplied probes clipped the third row by 28px. All 36 now show 6px clearance without scrolling. The final 108-case sweep shows stable tabs, all portrait centres reachable and no panel or deck overflow. The two wide controls recorded a small heading-only difference outside the changed breakpoint. Static recheck of F77 only. I ran no tests and the coordinator’s wider rerun was still in progress.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F77 | The third construction row fell below the panel for a group. | Resolved. | The compact group can share a row with the build deck. |

## Verification

The first fixture lacked a Barracks and offered ten economic commands. Adding it gave 12 and 11 on the two pages. Four sizes then failed before the layout change and all five passed afterwards. The 93 browser checks, lint and 22 unit tests passed. After adjusting the heading to steady the tabs at 30 villagers, the final 55-case browser run, build, lint and 22 unit tests passed. The 108-case sweep found one command origin per size and reached all 2,280 portrait centres. The tall serif title has a small vertical text overhang at both wide control sizes. The visible lettering was intact.

## Round outcome

Approved.
