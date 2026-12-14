# Review 39: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/trips27.patch` has SHA-256 `4ca6804da2aa4df03bacd86c15aeaaae9c3c48a4d5649b7299defd2c4f0c2044`.

## Reviewers and coverage

Codex review_whole checked gathering safety, stale caches, camp and builder access, queue recovery and compatibility.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 39, R10. Two findings against §6.4.

1. **Historical replay divergence.** `src/game/simulation/bridge/movementPlanOps.ts:363–374` drops the old failed-route lookup even for `legacyReplay`. The original lines 369–382 remembered failure by worker, node and structural revision. Have a villager try to gather across disconnected shores, transport it to the other shore and retry the same node before a structural change. Boarding and unloading move only the unit (`garrisonOps.ts:125–134,167–169`, `worldOccupancy.ts:141–146,320–322`). The original decision remains unreachable, but the new cell now produces a valid path. Preserve the original key and negative lookup for historical recordings. Test both modes on separated shores with constant revision, then bump the revision.
2. **Queue recovery loses its preference when widening.** `src/game/simulation/bridge/villagerGatherAssignment.ts:346,375–377` applies the alternate-step check only to the home list. Let the abandoned node be the sole one within 24 haul cells. Two safe free same-tier nodes outside it are equidistant from the villager. The lower ID requires the stalled east step and has haul 27, the other starts south and has haul 26. The home probe skips the abandoned node and the widened probe immediately returns east. Apply the preference to both safe lists within each existing 16-probe budget. Add this case to the recovery tests.

I checked the route masks and caches, drop-off fallback, camp anchors, builder-aware site search, timeout handling and replay wiring. No further material findings. All 23 manifest entries matched the checkout at intake and an in-memory reconstruction from `pre27`. Patch SHA-256 `4ca6804da2aa4df03bacd86c15aeaaae9c3c48a4d5649b7299defd2c4f0c2044`, manifest SHA-256 `8c9e1c76521d6174e8d0179cbcdcd209b0e9d96f0ea620e27a94fccd39107a7e`. Static review and supplied logs only. The focus log reports 152 passes. I did not execute the repros or long games.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F64 | Old replays could start gathering immediately after a ferry crossing. | Accepted. An unsuccessful approach used to last through the crossing. | Restore that memo for historical playback. |
| F65 | Searching beyond the home range lost the stalled first step. | Accepted. The safe retry should still prefer otherwise equivalent work reached through another opening. | Apply the preference to both safe searches and keep the probe cap. |

## Verification

The submitted 23 files matched the recorded input. The original 152 checks passed. Both new regression cases reproduced exactly before the fixes.

## Round outcome

Changes requested. The two repairs were sent for a single bounded recheck.
