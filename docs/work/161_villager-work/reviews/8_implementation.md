# Review 8: implementation

## Target

Seek Shelter at 5e42b9bc, with follow-ups on 58532a78 and 595c3fad.

## Reviewers and coverage

Two independent local reviewers inspected worker orders and input at the named revisions. One followed selection, keyboard routing and the compact and wide pictures. One followed the simulation, replay, work recall and the timing of the AI alarm.

## Reports

Both returned written findings in the session. No additional external submission.

## Findings and disposition

Closing the build shortcuts with Escape opened the menu instead. The previous walk and its remaining waypoints vanished on recall, a Villager kept walking to a converted tower, and a pending gathering order could overwrite the bell. Reproduced all four. Also reproduced the bell losing to automatic combat. Preserve the new job during shelter, check ownership before the next step, and return the keys to the same worker. The Scout alarm distinction and the click through a carrier were accepted.

## Verification

Ran a real Monk conversion, two ground legs followed by a bush before and after entry and load, one selected builder and two staying at work in a replay, and all three shelter gestures at and away from the Town Center door. A pending fight loses to the bell. Ordinary release still drops old orders. Checked Q and a click on the military tab followed by Escape, then F with real input.

## Round outcome

Addressed the findings in the shelter follow-up. No change to the separate age and combat coverage requirements.
