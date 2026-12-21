# Review 7: implementation

## Target

Drop Relic at 8bf920f4 and the previous change to releasing defenders at 5f05479e.

## Reviewers and coverage

Two independent local reviewers checked the click, shortcut and command paths. One covered selection, mixed groups, icon placement and compact and wide captures. The other checked the simulation, replay, rejection and interruption. An earlier review of the same feature before implementation set the questions. A separate review of the preceding fix checked the delay between the decision to release defenders and their departure.

## Reports

An old patrol can restart on the same tick as a drop or healing order. A carrier losing the last adjacent tile to another gets no explanation. A click through the selected Missionary to a relic also went through a wounded patient in between. The earlier release now names the healthy defenders and leaves a newly arrived casualty inside.

## Findings and disposition

End a standing patrol only on a successful replacement. When two carriers reach for the same tile, retain the second relic and explain the refusal during live play. Look past the selected carrier as far as the next hit. Keep the exact ground check for a visible relic at the feet of the carrier.

## Verification

Six failing assertions before the changes. Afterward 33 focused cases passed including movement, healing, overlapping hits, saves, commands and replay. The held Ctrl test during arrivals passed at both widths. The earlier injury test passed from live play and reload.

## Round outcome

Addressed all three findings. Added coverage for a loaded Monk with Redemption, the same House converted by a Monk with free hands, a restored incompatible healing task and a recording with the older rule. The original compact and wide results remain the reference for the icon.
