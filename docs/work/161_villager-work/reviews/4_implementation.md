# Review 4: implementation

## Target

Raid shelter in 5ffaa7d2 and contact distance in 901fbcc3. Check the player view and keep the resource and army coverage of self-play.

## Reviewers and coverage

Independent local reviews of the worker orders, the relic routes and the artwork. The delivery review covered both carriers, the production and research lists and the changed lab results.

## Reports

The workers could take shelter from either side of town. A retreat in progress needed a save test before the first admission. The relic tests for a guarded pickup used the old range. The worker and arrow sequences were clear. The Back to Work pick was in pieces and the Town Center said Idle mid-volley.

## Findings and disposition

Use a Castle and a House to block the final safe cell. Move the House by one tile and require the trip out and back, including a reload. A separate case in the wider run still put the Monastery too far away for a one-tick deposit. Move that building alongside the pickup, preserving the negative test with the wrong owner. Queue the retreat test with the distant Archer and correct the two HUD issues together.

## Verification

Both Monk and Missionary refuse routes in fire and walk via (36,17) with the gap open. The 22 route cases passed. The expanded run caught the one-step test. After moving the wall, the 81 focused cases and 173 architecture checks passed along with lint and typecheck. Both lab players reach Imperial with unchanged sets of producers.

## Round outcome

Keep the safety and range work. Follow through on the save and player feedback findings.
