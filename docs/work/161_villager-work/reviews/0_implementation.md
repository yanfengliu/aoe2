# Review 0: implementation

## Target

Work 161, through 96613599, for workers delayed at a missing drop-off and the first Mining Camp. The question was whether another unit can get through without crossing the same edge in the opposite direction on the same tick.

## Reviewers and coverage

An independent local traffic reviewer inspected the retry and movement rules. The main agent reproduced the conflicts and ran the movement, save and delivery tests. Automatic approval review rejected the external review command because it could send private code outside the workspace. All reviews here used local agents.

## Reports

The reviewer reproduced both grants at a retry, then found a second case in which no drop-off had ever existed. The [work record](../plan.md) documents both and the effects on longer matches.

## Findings and disposition

6c93f63e shares the retry condition between the carrier and traffic. 96613599 also accounts for a first drop-off and a walker starting after the opposite trip is already underway. Keep a separate regression for a jam with a third participant.

## Verification

In the closed passage a traveller previously delayed beyond 400 ticks arrived after 72. A miner delivered ten gold once after reopening the passage, also after a save. In the first-camp case the two units take turns.

## Round outcome

Both observed collisions have specific tests. Delays still occur on disputed approaches. The result gives no bound on waiting time under sustained opposing traffic.
