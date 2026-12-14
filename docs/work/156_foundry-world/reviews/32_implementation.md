# Review 32: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/research26.patch` has SHA-256 `6b43b3cfe4faf7c8b117c84251f695aa32bbebab947f1856ef1a16f728febdaa`.

## Reviewers and coverage

Codex review_io checked playback, seeking and world replacement for the in-progress research fix.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 32. Approve research26. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, staged tree ef7488c7edd88ea716aeea29b7b0472cbc855a26, research26.patch SHA-256 6b43b3cfe4faf7c8b117c84251f695aa32bbebab947f1856ef1a16f728febdaa, research26.sha256 SHA-256 b0ae10f9d4da502b5ad5fe191ae39e9c4cf0dea65f33462887a6de657fe45e37 and all six manifest files.

src/game/replay/ReplayController.ts:263–287 now keeps the replay world's runtime research index through continuous steps. The former reset erased the Feudal research flag used in src/game/simulation/bridge/systems/aiSystem.ts:146–160 to assign worker jobs. bridgeSnapshotSystem.ts:19–25 still flushes output. trainingMarketOps.ts:306 adds queued research and systems/productionQueueSystem.ts:173–180,251–256 removes it on completion.

ReplayController.ts:174–194,231–235 opens a new world on committed seeks. createWorld.ts:98–113 allocates its accessor and hydrateFromWorldState.ts:86–98 rebuilds research from that world's queues. ReplayController.ts:321–345 restores the separate live bridge and releases playback state on exit.

tests/replay/researchDuringPlayback.test.ts:7–53 compares live state with a direct seek and continuous playback at tick 31, then checks full state and the completed age at tick 91. No material side effect found. Static review only. No tests, browser or gates run. Custom timers were outside scope.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| – | [No material findings](#reports) | The replay accessor now lives as long as its world. | Keep the continuous and direct seek checks. |

## Verification

The new job assignment test failed at the decision during the Feudal upgrade and passed after the repair. All 59 focused tests and type checking passed. In the two local corpus runs all 40 intermediate checkpoints agreed through tick 20000. The separate custom timer discrepancy at the last tick is outside this change.

## Round outcome

Approved for this scope.
