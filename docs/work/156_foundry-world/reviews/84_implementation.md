# Review 84: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/reasons59b.patch` has SHA-256 `785920a0e1b62a663b2c58d982634abba292bf71b0296cd2051c556d9e6fe721`.

## Reviewers and coverage

Codex review_whole checked only the repair for F79 and its regression coverage.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F79 resolved.** Work 156 round 84, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All four files matched manifest SHA-256 `eb7fa0cfdb405a7ab3d7bde2fb7e83a5447fb3a6d441360999d697d4113c2402`. Comparing against pre59b reproduced patch SHA-256 `785920a0e1b62a663b2c58d982634abba292bf71b0296cd2051c556d9e6fe721`.

Research, training and Market buttons now include escaped simulation reasons in their accessible names before hover and return to their short names when available. The supplied logs show one UI and two browser failures before the fix, then 487 UI and 12 browser checks passing, including the locked age and live food shortage. The evidence now correctly identifies a 130 gold charge and 100 gold delivered to Player 8. Static recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F79 | Locked controls omitted the reason from the accessible name. | Resolved. The name includes the escaped refusal until the command becomes available. | The UI test checks all three groups and the browser test checks the locked age and the last food spent on villagers. |

## Verification

487 UI and 12 browser tests passed. Chromium reported the missing prerequisites on the disabled age button before hover.

## Round outcome

Approved.
