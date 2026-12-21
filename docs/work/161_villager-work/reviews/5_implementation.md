# Review 5: implementation

## Target

Worker alarm at 94f50e1a and command feedback at 651b8808.

## Reviewers and coverage

Independent local code review of the alarm, including teams, saves and visibility. Independent local visual review of the selected Town Center, Castle and Dock, including the armed and unarmed controls.

## Reports

The save held the worker's identity without storing the attacker. One individual call could delay an entire shelter's release. The HUD reviewer confirmed a connected pick, correct tooltip, and correct firing and idle states.

## Findings and disposition

At the all-clear test both the worker admitted after a hit and one still outside a full shelter. Keep the response personal. Also check every button that existed before garrisoning against the same screen coordinates after the first arrival and the last departure.

## Verification

A live Archer in the bridge left 15 unrelated workers inside past the end of the raid. With a larger shelter, 17 others stayed in alongside the responder. The control without a hit let all workers go. At three wide viewports a mouse click at the old position of Train Villager queued nothing. At three compact widths the bell and flag moved instead.

## Round outcome

Keep the attack display and the individual call. Anchor the controls in 0.4.119 and handle release with the individual portrait orders.
