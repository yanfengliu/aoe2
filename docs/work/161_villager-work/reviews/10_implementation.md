# Review 10: implementation

## Target

Revisions f26202e7 and d66f24d1. Review command priority on a shared tick, builder queues, save and replay, including the first trip after a site changes hands.

## Reviewers and coverage

Independent local reviewers traced the player command and shelter handlers, construction queues, the economy and browser targeting. I checked exact inputs before and after restoring saved positions and compared the rendered outcomes.

## Reports

Review found replacements erasing work after instant entry, a full queue rejecting a new site after Stop, and old and new jobs competing when a placement failed. Follow-up tests exposed continued work at captured sites, repair costs after conversion and full loads trapping a builder without a drop-off.

## Findings and disposition

Apply plain orders to outside units. Only a Stop that actually takes effect can retire a job. Recheck space and resources when a placement runs. Continue to the next valid site after conversion and check a repair target before walking or spending. A loaded worker can build the first waiting drop-off for that load if there is none.

## Verification

Reproduced the lost job, occupation, full queue, conversion and delivery cases first. Measured 45.83 HP rising to 89.58 HP after the ram changed hands. Checked that health and stock stay fixed, and the worker takes the next waypoint. Compared seven 1920 by 1080 pairs with changes to workers, sites, visibility, the minimap and status. Checked a real replay entry with live build shortcuts open.

## Round outcome

Correct the cases in 0.4.124. Keep the gate on the complete revision, including the updated HUD test doubles and the original deposit assertions.
