# Review 3: implementation

## Target

Orders, idle crews and production cards between live ticks. The first pass covered the traffic work from 021820f8 as well.

## Reviewers and coverage

Independent local review by side_review. Controls reproduced early idle recall and covered restored orders. Gallery checked the width boundaries and compared keyboard results. I exercised the actual inputs and the same-frame case.

## Reports

Direct findings and reproductions in productionBatch, pendingIdleRecall, unitSelectionHotkeys, de-unit-selection-hotkeys and production-batch.

## Findings and disposition

Two house foundations that overlap reserve one price. Apply staged trades at the changing rate on a private wallet. Treat human jobs and deletion as busy before the tick, including additional builders. Block group recall, Delete and self-rally through active overlays. Count the requested last place in both the capacity label and key availability. Alt+Comma must see a new scene even before its first scheduled draw.

## Verification

The old view left the Town Center selected and picked 50 units after two frames. The fixed build picked 50 immediately and after two frames. The tech tree stopped Alt+T and the flag stayed unset. Both the saved game and the loaded selection with five reserved slots have tests. Narrow and wide captures show the command groups and the count at rest and in use.

## Round outcome

The owner kept the existing save format. No cancellation or refunds are offered. Prices changed by an intervening upgrade cannot be reconstructed from a queue entry alone. Continue with the integrated release checks.
