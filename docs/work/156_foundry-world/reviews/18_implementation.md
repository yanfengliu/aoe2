# Review 18: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/perf13.patch` has SHA-256 `8ce14af56b1ab633482af89668b3c53c49d3796a464b8c75353f48831f727d19`.

## Reviewers and coverage

Codex review_whole checked the two pathfinding optimizations against the snapshot immediately before them.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Approved for the two movement optimizations.** No material correctness or test gaps found in the bounded R10 review. I verified base `73bb02632cd257be3f8cf084bdfb46e630952472`, `perf13.patch` SHA-256 `8ce14af56b1ab633482af89668b3c53c49d3796a464b8c75353f48831f727d19` and all four resulting Git blob IDs. I compared the two runtime files with `tmp/perf13/unoptimized/src`. That snapshot already contains the explicit walk-order wiring in the wider patch.

- **Gate probes.** `src/game/simulation/bridge/cellPassability.ts:250–308` keeps the prior terrain and water rules. Only absence of a gate in the entire blocked claim list is cached. A revision change clears the table. Foreign worlds and missing revision sources bypass it. A real gate still tests completion, ownership and allies per lookup. `tests/simulation/gateQueryCost.test.ts:41–71` exercises repeated wall probes, an overflow gate, team changes, removal and a foreign world with colliding IDs.
- **Repeated unit-range searches.** `src/game/simulation/bridge/movementPlanOps.ts:421–456` keeps the existing candidate order and path search. The bounded cache checks start cell, target, range, unit ID, generation, owner, type and structural revision. Successes are copied while preserving the stationary destination and next-step identity. Null answers are cached too. Foreign worlds, missing units and missing revisions bypass reuse. `tests/simulation/movementPlanOpsCacheKey.test.ts:153–263` compares with fresh searches and counts probes through endpoint, topology, range, owner, domain, generation and world changes, including mutation of returned answers.
- **Invalidation.** I traced `wirePreSeedOps.ts`, `approachPlanCache.ts`, `worldOccupancy.ts`, `gates.ts`, gate completion and both conversion paths. Structural claim changes, terrain clearing, gate completion and conversion announce revision changes. The range cache relies on teams remaining fixed after seeding, consistent with current game writers. A future team change during play would need the same revision notification.

**Limits.** Read-only source and test inspection. No builds, tests, browser runs, benchmarks or checkout edits. Timing improvements are outside this review.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

The ordinary wall test reduced 50 lookups to one. Repeating a unit approach twelve times avoided 180 passability calls after the initial search. A single worker passed 51 tests for paths, gates, conversions, ferries and occupancy. The coordinator also alternated 150-tick chunks on four saved games with on-demand projection. All 24 checkpoint fingerprints and four final state digests matched. After excluding the first pair the respective CPU milliseconds per tick were 5.14 to 4.90, 8.82 to 6.38, 26.81 to 23.52 and 44.68 to 34.37. These are observations on an M5 under shared load, specific to the saves and separate from display FPS.

## Round outcome

Approved. Both caches are bounded by the map or entry limit and remain outside saved state.
