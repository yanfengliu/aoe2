# Review 12: implementation

## Target

66187a97a6075c30c44f91a871013fab90b3bd68 and the Unload card at 7aeae63ed4ebc2492abc45b842aedc50119d43a7. Verify the worker corrections at 81611b1e and the first complete trip, through input, AI, shore contact, capacity and cargo.

## Reviewers and coverage

Three local reviewers checked worker orders and movement, water routes and passengers, and visible input with mixed selections. I exercised the scenarios on the live bridge and the controller.

## Reports

The worker corrections held up. A replacement pickup in the same pause could revive old walkers. Boarding counted as walking into shelter. The ship could order itself away. A Monk lost a carried relic and deployed siege moved without packing. A ship could choose blocked water. The card could give Unload to a mixed selection and the old help asked for another click.

## Findings and disposition

Release the whole party when the host cancels. Separate a transport target from a shelter. Allow pack time, keep relics with their carriers and return a lost relic to shore. Share reachability between members of a party only for the same owner, tick, region and revision. Check live sea access on the computer ferry. Prefer the hull over fish, name the target while walking and keep the Q command specific to ships.

## Verification

One trap redirected the approach and still allowed a crossing. A row of five at the pickup or landing reproduced the stall. Reproduced the other findings with full and partial groups, before and after reload where relevant. Checked the help and activity with player inputs.

## Round outcome

Carry the corrections with 0.4.126 and keep the new regression cases in the regular suites.
