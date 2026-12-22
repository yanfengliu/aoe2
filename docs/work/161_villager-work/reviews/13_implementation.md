# Review 13: implementation

## Target

The crossing corrections on 09d48f7d65eed12ebe7a6f8d726533b723e23c99. Check what happens if a ship departs or disappears during boarding.

## Reviewers and coverage

Two independent local reviews followed input, the lifetime of a reservation and the simulation through cancellation. A reviewer rechecked both repairs with their regression tests.

## Reports

Both found a stranded packing timer. One also identified a missed departure when a packed Trebuchet was already beside the vessel.

## Findings and disposition

Ship cancellation now ends an interrupted packing transition in the original position. A packed Trebuchet can step directly aboard. The ordinary stationary test distinguishes it from a deployed or transitioning one.

## Verification

Stop, a new destination and sinking each left 33 ticks on a timer after 80 steps. A packed unit stayed at (13,10) when given an immediate departure. Reproduced all four failures, then passed all 161 focused cases including load and the next order. Passed 173 architecture checks, typecheck and lint.

## Round outcome

Keep both corrections with the crossing, including the same-pause tests.
