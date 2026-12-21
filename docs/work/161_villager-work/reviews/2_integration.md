# Review 2: integration

## Target

The review covered the Shift order at 39d46456, the hosted control in 92c7f296, picking and traffic at 0dd2c8d3 and b32a2aec, garrison payment and release at aa656e1e, and the corrections in a7682f2e and 4cd3a4d7.

## Reviewers and coverage

Three local reviewers checked clicks and the House control, traffic and pending work, and Town Center admission separately. Final source reads used the committed revisions against their parents. The main agent ran the tests, inspected the hosted trace, replayed the mouse actions and compared the rendered scenes.

## Reports

The reviews found a wait reset on the last step of a timeout, a removed target suppressing a free Farm, a test that could inherit a prior mouse order, and two further cases involving repeated targets and a ground click during a garrison walk.

## Findings and disposition

b32a2aec preserved the first requested step and skipped lost orders. 0dd2c8d3 starts each body and feet test from its own match. a7682f2e reads the current House button, rectangle and hit together. 4cd3a4d7 ignores the ending node at the final swing and keeps the first ground waypoint behind a finishing task.

## Verification

Fifty-four independent body and feet clicks passed at three desktop widths and three zoom levels. Twelve repetitions of the House walk passed. Both orders on leaving shelter and the first Shift moves passed at 1280 and 1920, including the distinction between continuing on berries and taking a later tree. See [work 161](../plan.md) for the counts and recorded checks.

## Round outcome

Final reads of a7682f2e and 4cd3a4d7 found no material problem. The tests cover chosen scenes and zooms. A separate full-size comparison showed a carried relic still rendered on its plinth.
