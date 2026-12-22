# Review 2: implementation

## Target

Mining contact in 1e31e5e1 and the follow-up for 0.4.149.

## Reviewers and coverage

An independent reviewer checked the packed geometry and movement rules at 1e31e5e1. I reproduced the examples, changed the contact solver and repeated the review at the original and translated sites.

## Reports

The approach limit failed at three extra outcrops. When the last layer gave way, endpoints looked safe but two people passed through one another. Separate inspection of the grip and timings also found the free hand and a strike unrelated to the extraction.

## Findings and disposition

Added translated three-worker fixtures at (5,12), (6,12) and (14,16), and sampled the change of cut at (11,15) and three larger sites. Keep established footholds where possible. Test both the actual point and the space occupied by the head. Solve for both palms and follow the work accumulator.

## Verification

The previous build failed 17 of 84 focused cases and both mining projection cases. All 84 and the 19 projection tests now pass. Also checked 60 browser cases, 173 architecture cases, the four mining meshes, menu artwork, types, lint and production build. See [the measurements](../design.md) for the wider searches and their limits.

## Round outcome

Both reviewer examples are fixed. The low ridge can still conceal a small part of the head in the normal camera. Inspect the strike in motion, the loaded return and the final build.
