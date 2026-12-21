# Review 11: implementation

## Target

Reviewed a5e473b71e072024a2fb6a41c0b7da86a3adea2d against Shift orders, construction completion, deposit, cancellation, ownership and shelter.

## Reviewers and coverage

Three independent local reviewers checked the player controls, queued orders, and the timing of shelter and construction against that revision. I reproduced the two remaining construction failures through the simulation bridge and checked both live and reloaded crews.

## Reports

Stop, conversion, refused placements and same-tick entry held up. A stale site still prevented some members of a crew from starting food work. Ordering construction by Shift-clicking a friendly foundation already in place could still strand a full carrier.

## Findings and disposition

On completion check the work still available to each builder, including the owner and unit type at each site. Store the construction intent of an order at an existing site just as for placement.

## Verification

At the Mill at (10, 16), deleting the waiting House at (8, 14) left six builders idle and two foraging. All eight now gather. A villager carrying ten wood with no drop-off now finishes the waiting Lumber Camp, deposits ten once and resumes on the tree. Both checks pass after a reload.

## Round outcome

Correct both failures in 0.4.124. Keep the two examples in the food and delivery suites.
