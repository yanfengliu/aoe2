# Review 9: implementation

## Target

Revisions 94306bc1 and d3020cd3. Check shelter, Stop, command pictures, the three targeting modes and replay.

## Reviewers and coverage

Independent local simulation and interface reviewers read the exact revisions. I tried the reported races against the live game and checked the changes in the browser, on save and after restoring.

## Reports

The previous shelter fixes covered the isolated cases. Review identified a lost job when orders arrive together, an old patrol after conversion, stale aiming on a relic pickup and after minimap orders, and conflicting build shortcut help.

## Findings and disposition

A queued order waits behind the saved job. An order that arrives after entry cannot take it away. A Stop still works on the approach. Retire the route at conversion. Derive Patrol from the selection that owns its picture. A right-click on the minimap cancels aiming as in the world. Update the Escape paragraph.

## Verification

Confirmed seven failing simulation cases and three failing browser interactions before correction. Compared the returned worker at 35 and 155 ticks. The two relic pickup pairs match pixel for pixel. The hidden aim needed a direct browser assertion.

## Round outcome

Accepted all findings. The follow-up keeps a pending resource order through an immediate entry, ends stale patrols and matches the minimap to the world.
