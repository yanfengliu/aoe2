# Review 53: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/orders37.patch` has SHA-256 `2df5b4f4610f41c419740547f36ef11fac7c3996ed40abebe717818379312105`.

## Reviewers and coverage

Codex review_whole checked activity labels, group summaries and compact cards.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 53, R10. Two active orders still have misleading solo and group labels.

1. `src/game/simulation/selectionActivity.ts:144–166` checks gathering only for villagers. Fishing ships have the same gatherer component, and gathering clears the unit command. In `fish-trap-fixture`, complete the trap at (18,9), order the selected ship to gather there and advance a tick. The working ship falls through to Idle. Include fishing ships in the gathering and drop-off path and test both phases.
2. `selectionActivity.ts:70–71,128–129` calls every attack-move leg “Attack move”. A scout ordered to patrol an empty lane receives exactly that internal command on each leg, alongside a standing patrol route. The new label loses the distinction from a one-way attack move. Check the route for that command, preserve actual combat priority, and test both orders and cancellation.

I inspected the comparison sheet and all three compact captures. The repair and garrison labels, separate sheep count and fixed command positions look sound in the supplied cases. Both supplied hashes matched, and the nine files reconstructed from pre37 matched the manifest and checkout. Static review only. Patch SHA-256 `2df5b4f4610f41c419740547f36ef11fac7c3996ed40abebe717818379312105`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F70 | Fishing ship gathering and drop-off appear idle. | Accepted. | Read the gatherer task for both worker types. |
| F71 | Patrol legs are labelled as ordinary attack moves. | Accepted. | Read the route when the current order is an attack move. |

## Verification

Five incorrect idle labels and two clipped layouts reproduced before their corrections. The focused suite passed 168 tests and the browser run passed 132, including four viewport widths with actual repair clicks. The overflow test now exercises a six-order selection. Fixed frames confined changes to the selection area.

## Round outcome

Changes requested. Recheck F70 and F71 only.
