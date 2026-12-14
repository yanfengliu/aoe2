# Review 41: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/spacing28.patch` has SHA-256 `e45ba2755c9505d47ce4c1194c55dd031f652e7394c23bbacea13d3113a2fa2c`.

## Reviewers and coverage

Codex review_whole checked crowd spacing, read-only presentation and motion.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 41, R10. One material animation regression.

- `src/rendering/displayedUnitSpacing.ts:61–63,100–102,194–198` offsets both walkers and stationary neighbours. `voxel/aoeVoxelEntityPrep.ts:259–265` passes the shifted coordinates into `voxel/aoeVoxelUnitAnimation.ts:221–244,285–352` as travel. In the stopped-pair test, give the stationary villager at (8,4) the building verb. As its neighbour moves from x=7.5 through 7.75 to 8, the displaced builder acquires a gait and loses its hammer loop for the motion window. A stationary striker also turns toward the displacement instead of the target. The models use these weights and heading (`foundry/WorldModels.ts:157–165`). Derive motion from the original interpolated position, retaining spacing for model placement, picking and overlays. Exercise the smoother through animation preparation with a stationary worker and a passing unit, including strike facing.

No other material finding in §12.6 spacing, same-time redraws, reset paths, visibility or selection. Live views are filtered before spacing. The picker and marquee use displayed entities. I verified both SHA-256 values and all three entries directly and reconstructed from `pre28a`. Patch SHA-256 `e45ba2755c9505d47ce4c1194c55dd031f652e7394c23bbacea13d3113a2fa2c`. I inspected both supplied comparisons, the locality regression and the 77-pass and frame-step logs. Browser and click evidence predates the locality repair. Static review only, no independent execution.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F66 | Visual separation makes stationary workers walk and turns attacks away from their targets. | Accepted. Offset motion should never change the sampled activity. | Round 42 uses the interpolated position for animation and the displaced position for geometry and picking. |

## Verification

77 focused tests passed. Inspected worker overlap, sampled motion and tested picking. A passing neighbour reproduced the faulty motion in two new assertions before repair.

## Round outcome

Changes requested. Rechecked in round 42.
