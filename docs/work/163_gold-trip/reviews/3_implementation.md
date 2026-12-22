# Review 3: implementation

## Target

The complete change from 9a9d105e to e76f713c.

## Reviewers and coverage

An independent source reviewer ran the initial gold order using the projection and actor animation adapter. I repeated both sequences with different gaps between frames.

## Reports

A final hit was missed when tick 341 was not displayed. An early return at 133 produced a false strike on tick 134. Full verification also detected an instantaneous change of grip at the start of a fall and two HUD spacing values declared outside the shared theme.

## Findings and disposition

Compare the visible local cargo with the previous observation and confirm the expected time. Only a live frame spanning at most five ticks can inherit the strike. Restore the dropped-tool pose and ease it out during the fall. Declare both spacing defaults under the shared HUD root.

## Verification

Seven focused failures reproduced before the corrections. All 77 targeted cases, 19 full projection comparisons and 173 architecture tests passed, including an early return with one gold, the two through six tick cases and a sample 10 milliseconds after a fatal blow. The types, lint, production build and 34 browser interactions passed. Matched captures at 340, 342, 343 and 344 showed the last hit at the missed-step boundary before the pack appeared.

## Round outcome

Both reported errors corrected in 0.4.150. No change to the serialized match or command stream. Keep the replay and handoff checks in the release pass.
