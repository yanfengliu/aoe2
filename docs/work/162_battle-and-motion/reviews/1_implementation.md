# Review 1: implementation

## Target

Conquest exceptions, side victory, the match result, countdown display and siege routing on the shared implementation over fce6e513.

## Reviewers and coverage

Independent local review by side_review. I checked the findings against the simulation, display code, saved games and the recorded human command queue.

## Reports

The reviewer sent the cases directly. Reproductions are in teamVictory.test.ts, aiConquest.test.ts and victoryCountdownReplay.test.ts.

## Findings and disposition

An eliminated player could get a personal win when an ally completed a Wonder. An old terminal defeat could credit the wrong enemy after a tie. A nearby wall on an island blocked a reachable objective. A load could preserve a clock under an unfinished building. Recording schema 3 already carries a human queue, so the queue cannot establish which match rules were in use. The playtest observer could also disagree with a completed match that still had armies.

## Verification

The elimination, old winner, island, restored clocks and both schema-3 cases failed before repair. Passed 103 checks across eight files. Recorded the same scenarios with the shipped f5fe68ff simulation and verified 23 segments on the new build across the tied Wonders, divided relics and the opening town. The observer passed 116 tests.

## Round outcome

Accepted after repair. Follow the new resolver through the secondary replay tools and fresh matches.
