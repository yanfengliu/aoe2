# Review 47: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/walls33.patch` has SHA-256 `441a09a0cbb2860553ef325a36f50b43fd133b0f2729f196f9efff0482eb9b72`.

## Reviewers and coverage

Codex review_whole checked the fortifications, placement, grip, sources and regenerated art.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 47, R10. One material ownership regression.

At `src/rendering/foundry/buildingShape.ts:20–42`, any two opposite neighbors can suppress the middle stone wall’s badge. Place complete stone walls at (4,6), (5,6), (6,6) with owners 1, 2, 1. The center gets `plain-x` because 11 modulo 3 is 2. All 862 `stonePlain` vertices have zero heraldry. Consequently `material.ts:33` drops the owner’s color entirely, making an enemy segment visually identical to the friendly infill. The prior stone wall carried owner color. Preserve physical joins across owners, but reserve plain panels for interiors of same-owner runs. Cover both axes with a mixed-owner example and verify a colored model after an owner change.

The projected adjacency, axis cache, hull rotation and presented triangles otherwise agree for the reviewed cases. The six images show straight gate lines and repaired wall turns. Diagonal-only gate neighbors still default to a cardinal gate, a visual limitation outside the supplied captures. The added basket checks cover sideways displacement.

Both supplied hashes and all 13 files matched pre33 plus the delta, including the three binary hash pairs. The three cached GLBs match their pins and credits. Static review only, no builds or tests. Patch SHA-256 `441a09a0cbb2860553ef325a36f50b43fd133b0f2729f196f9efff0482eb9b72`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F68 | At a join with another player’s wall, the plain version of the middle panel may show no team colour. | Accepted. Joins follow occupancy but a badge may be omitted only inside the same owner’s wall. | Keep the badge across both directions and on an ownership change. |

## Verification

Before the change two straight gate tests and both diagonal connections failed. The player-built corner then exposed a narrow gap. After moving the shield inwards, the baked and instanced posts touched at full working height. Both materials passed, 42 focused checks in all. Ten paired captures include the player-built L and both art styles. The control town with no walls was identical. The basket now checks horizontal hand contact too.

## Round outcome

Changes requested. Recheck F68 only.
