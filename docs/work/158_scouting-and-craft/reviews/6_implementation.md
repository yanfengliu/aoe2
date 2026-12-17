# Review 6 · Siege carriages at the wall

## Target

Check the visible approach, wheel and beam geometry, hitting a building through a crowd, the last strike and the two-way content census. Keep movement, damage, orders and fog unchanged.

## Reviewers and coverage

Independent Codex reviewer ram_review inspected `1debce577676ad2927fe9ea20ace3e73be6ebe3a` through `4530b0476c2363fd40e2a4f759277573b320ae6b` read-only. The coordinator ran the scene captures, steering checks, replay and simulation tests.

## Reports

### Codex ram_review

The joints, model selection, picking, sight guards and unchanged producer assertions were sound. The new correction at the wall could put two rams in the same place. Neighbouring roofs crossed at a Castle. An earlier attacker could slip away during a later lethal blow. Motion could skip half a tile or more at contact. Near a bank the old crowd correction could push the carriage too far toward the tower.

## Findings and disposition

In the single-opening fixture ordinary orders put two identical carriages at the same displayed point on tick 31. On tick 56 three rams shared the same approach cell. The correction at `4b33f5ffef7b9f5f2d1a0a73ff0b9b3c4917b553` gives the logs separate points on the wall and holds the earlier pose through a later lethal blow. Shore checks use the four tyre contacts. A first attempt constrained only the axle centre and the rear wheels visibly hung over the water. A column of 70 checks that the contact batch at `8ff8ae2a5b89fe40d8346d12f6e331769375df6c` keeps earlier shadows when it grows.

## Verification

The no-attack census failed on different spending after the new relic routes. The two 45,000-tick runs reproduced the difference. The updated expectation at `0a46ccff035426955353eb1eb3bafc3b9d99dc75` changes the technologies each seat completed and leaves the expected producer sets, construction work and assertion code unchanged. Both Imperial economies and the two-way check passed.

In 18 comparisons of the three new models, the control scene was pixel-identical. The changes to wheel contact affected just the ground in 11 more matched views. In the formation comparison the open route, long corridor, three separate houses and empty control did not change. The single Castle control differed by at most two levels on 24 smoke pixels. The isolated ram bake reproduced exactly and left the 21 other models in its previous pack unchanged. Rebuilding the full library requires the external 3d-maker studio and dataset.

## Round outcome

At `f227319bc6e45a986efaa00b3a798029e3561916` the last approach rolls continuously and the flanks hold position when the leader moves through the opening. At 60 Hz the maximum displacement of a carriage in the three-order scene fell from 1.3285 to 0.0921 tiles per frame. All 133 frames from seven matched sequences and three controls were compared. Chromium decoded all 89 frames of the four saved clips exactly. The 252 affected tests and 173 architecture checks passed.

The bounded read-only recheck found no blocker in these cases. The moving units can partly obscure each other at the breach. The reviewer noted that the log can move back by about 0.22 to 0.24 tiles in the first frame of a rolling strike. The movement bound above applies to the carriage only.
