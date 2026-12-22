# Review 2: implementation

## Target

Control-group recall in fog, the replay manifest, target selection and countdown warnings in the uncommitted follow-up over 0221f82c.

## Reviewers and coverage

Independent local review by side_review. Controls examined unavailable group members. I checked the recording tools and the command chosen with and without a concealed wall.

## Reports

Direct findings reproduced in controlGroupAvailability.test.ts, aiConquest.test.ts and gameAudio.test.ts.

## Findings and disposition

The playtest corpus and comparison script now use the recorded resolver. A small assault chose a different target because of an unseen wall. The decision now uses terrain behind fog and visible blockers in shared sight. The actual unit must still navigate the wall. The warning bell missed an enemy clock overtaking a friendly clock. It now compares the clock kind and owner. A sheltered unit could hide the card of its available group and receive a field order. Filter on recall and append while preserving the saved group.

## Verification

Two new red cases for the wall and bell, then 74 green across seven files. Six group cases failed first, then 59 checks across eight files passed. Real keys and clicks exercise the Town Center and Transport Ship.

## Round outcome

Review findings addressed. Check both recorded and ordinary play before landing.
