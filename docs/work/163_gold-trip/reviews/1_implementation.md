# Review 1: implementation

## Target

Idle villagers, Settings and the surrounding playfield at 1e31e5e1.

## Reviewers and coverage

A separate source reviewer checked the HUD and keyboard paths. I reproduced the disabled-state issue with real browser input and repeated the opening and both opaque-surface sweeps.

## Reports

The dimmed button let clicks reach the map. The help showed Shift-click but left out the keyboard equivalent for selecting everyone.

## Findings and disposition

Keep pointer hit testing on the native disabled button. At zero show only the idle state. At a positive count expose both shortcuts to assistive technology, display the name, keep the count visible, and include Shift+Period in the help.

## Verification

At 1440 by 900 on aoe2-prototype, send three villagers to (5,12). Centre the camera at (13,14) with 2.4 zoom and click the dimmed button with each mouse button. On the old build the task changed on all three workers and the selection emptied. After the change all three stayed on gold and selected. No canvas event reached the probe. All 24 targeted browser cases and 173 architecture tests passed, plus type checking, lint and build. Compared the active tip at 800 and 1920, the disabled one at 1440 and the selection at 1920. The latter frame stayed pixel identical.

## Round outcome

HUD follow-up accepted. The worker poses and final scene review stay open.
