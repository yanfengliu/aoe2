# Review 34: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/nav26p.patch` has SHA-256 `dd94152b2835b150ffdee6077ce7d408f213f59424a1bd0c44187dc1dfbd10ed`.

## Reviewers and coverage

Codex review_whole rechecked the two changes to keyboard focus and their tests against the previous working files.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 34 resolves both round 33 focus findings. Verified main base `73bb02632cd257be3f8cf084bdfb46e630952472`, `nav26p.patch` SHA-256 `dd94152b2835b150ffdee6077ce7d408f213f59424a1bd0c44187dc1dfbd10ed` and `nav26p.sha256` SHA-256 `5ccf6023e02b94b7898328b95c48987f100f2544898be00f03df6e1c5afbf67d`. All five resulting files matched the manifest. Reversing the patch in memory recovered the three overlapping round 33 working-file hashes and the two previously untouched files from tree `ef7488c7edd88ea716aeea29b7b0472cbc855a26`.

1. **Prior Sessions.** `src/ui/annotation/MarkerListPanel.ts:185–196,316` transfers focus to the toggle before disabling a focused row or replacing the list. `markerListNavigation.ts:37–39` moves it to Close before replay hides that section. Both paths respect focus that has left. `tests/annotation-ui/MarkerListPanel.priorReplay.test.ts:70–126` covers success, failure, discard, deliberate focus departure and Escape.
2. **Menu ownership.** `src/app/bootstrap/createApp.ts:395–398` suppresses Alt+L while the menu, replay dialog or annotation form is open. `tests/browser/annotation-ui.spec.ts:51–81` checks that Resume keeps focus, then opens a prior replay via Enter and verifies that successive Escape presses close the list and replay in that order.

**Limits.** Static recheck of the two repairs and their tests only. No independent browser, test or build runs. No checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F59 | [Prior session focus](#reports) | Resolved. Replay, failure and discard preserve a keyboard target without reclaiming focus that left the panel. | Keep the async and browser tests. |
| F60 | [Background access](#reports) | Resolved. The shortcut respects the pause menu, annotation form and replay dialog. | Keep the Return to Game focus assertion. |

## Verification

Three new regression cases failed before repair. All 70 focused tests and 18 active browser tests passed after repair. Two existing visual cases remain skipped. Chrome and WebKit both kept the overlay in front and left the replay timeline open after the first Escape.

## Round outcome

Approved for this scope.
