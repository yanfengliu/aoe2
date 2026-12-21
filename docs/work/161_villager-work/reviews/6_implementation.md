# Review 6: implementation

## Target

Individual release from a building at b54a88a2. Review both the click and the automatic end of a raid.

## Reviewers and coverage

Independent local reviews of the simulation and the interface. The first covered the order of systems, injury timing and restored games. The second followed the pointer handlers and inspected six full and compact captures.

## Reports

The UI keeps a pressed portrait and its original neighbours stable. The reviewer requested a test where another person enters during a Ctrl-click. The simulation reviewer found an order to release everyone when all the people currently inside could leave. A worker still walking in could arrive before it took effect.

## Findings and disposition

Keep a list of the people to release while an injury is recent, even when everyone already in the shelter should leave. A blanket order exposed the worker 50 ticks early. Hold the mouse down through two admissions in a separate browser test.

## Verification

In the failing game there were 17 occupants at 150, 18 at 151 and none at 152 in both live and restored play. The new expectation at 152 is the injured person alone. Also test entry before the decision. The held Ctrl-click keeps the original portrait and the two arrivals at 640 and 1920.

## Round outcome

Carry the fix and both regressions in 0.4.120. The explicit G command still releases everyone.
