# Review 4 · Last impacts, fog reads and the price census

## Target

Check whether a destroyed building falls from its visible state. Check copied fog cells against the earlier projection and investigate the unexplained loss of a unit worker in CI.

## Reviewers and coverage

Independent read-only Codex reviewers worked on the revisions below. The coordinator ran gates and controlled GPU captures separately.

## Reports

### Codex impact_review

At `9e05cbb0b0048aa1cdfe97c85c8ad3f8d3c124a0` a falling wall could turn when a neighbor disappeared. Destroying the last building also ended the match on its initial pose. The review found no blocker in witness filtering, replay across an impact, picking or cleanup.

### Codex vision_cost

Compared the game before and after `0f72316b3a1f351a95fc3ce83411c03db33bb700` using the five paired match results. The save and projection hashes agreed on both maps. The duel slowed in every pair and the four-player results varied. Isolate the projection cost with the same engine on both sides before claiming any speedup.

### Codex worker_exit

The worker log in [run 49994306746](https://github.com/yanfengliu/aoe2/actions/runs/49994306746) supplied no exit cause. On `0f72316b3a1f351a95fc3ce83411c03db33bb700`, detached price-test panels held worlds via document and window listeners. Five remained reachable through two collections.

## Findings and disposition

Keep a wall's first axis per viewer and event. Finish a live collapse on a copy after the last tick, respecting pause and replay. The price helper now destroys its panel before removing the host. The [register](../../../learning/defect-register.md) records that leak and the separate browser timing problem. The visibility comparison still needs controlled measurement.

## Verification

At `6b01e7e6573634d4d74d8d019e734b24395ee8a4` the independent recheck held the original wall on the z axis after removal and rebuilding. A new viewer saw the x axis. A single barracks fell while the world stayed on tick 1 and the rest of the scene stayed at 100 ms. Pausing for 510 ms left it still. After 1.84 seconds of motion the ruin stayed gone through a forced redraw. Three seconds in the replay bridge left its copy unchanged. The price census completed at a sampled 585 MiB peak across 445 seats after `178b7a239fc53d4def5f05e247aaaace3b625f8a`.

## Round outcome

Both impact findings passed the original reproductions. The census no longer retains listeners between panels. The worker exit remains unattributed.
