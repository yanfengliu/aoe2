# Review 60: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/vessels43.patch` has SHA-256 `9cc260e845f669def1a4e4b99e1cf01ac1b64ec2da53f226fac2dd110e5d6257`.

## Reviewers and coverage

Codex review_whole checked the ship and pier adaptations, draft and selection, picking, regenerated portraits and map art.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 60, R10. No material findings. Both supplied hashes matched. Reconstructing all 17 entries against pre43, including the six binary hash pairs, reproduced patch SHA-256 `9cc260e845f669def1a4e4b99e1cf01ac1b64ec2da53f226fac2dd110e5d6257`. Across the three packs all model keys remain present. Only ten ship meshes and the pier changed.

The live mesh receives the scaled draft and heave. Picking reads that transform and excludes submerged hits. The oval uses the same heading as the vessel, including drag previews. The other marker paths retain their original dimensions. Map illustrations use the hull section to place the waterline and wake.

I reviewed the failing waterline, pier and ring cases, the submerged rudder control, supplied comparisons and logs for 828 renderer and 17 browser passes. All nine scenes matched in both export orders. Static review only. I did not run tests, generate art or operate the game.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | No further review for this change. |

## Verification

Regression tests first exposed no hull contact, a solid slab beneath the fishing pier and a 0.396-tile ring inside a 1.48-tile vessel. The rebuilt game passed 828 renderer tests including waterline intersections on all 16 ships, submerged picking, turning ovals and eight-heading health clearance. All 17 focused browser cases passed. The production build and focused lint passed. Both art modes were inspected across 17 fixed shots. Four unselected control views matched pixel for pixel after the marker change. Reversing the export order reproduced all nine map illustrations.

## Round outcome

Approved.
