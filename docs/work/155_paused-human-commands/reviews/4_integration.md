# Review 4: integration

## Target

aoe2 main at `b4f1e7b20a16fa8258e06fb0ba2a9907571fb3ad` against `73bb02632cd257be3f8cf084bdfb46e630952472`. Limited to the 16 files named in [round 3](3_implementation.md).

## Reviewers and coverage

Codex review_155_integration checked the landed human command and replay corrections directly in Git. The reviewer worked locally and did not run the suites. No external review service was used.

## Reports

### Codex review_155_integration

**Approved for work 155.** I reviewed the 16 correction files in `b4f1e7b20a16fa8258e06fb0ba2a9907571fb3ad` against `73bb02632cd257be3f8cf084bdfb46e630952472`. All 16 remain unchanged at `8922029f15cc31ccc2ac09418b56cfac37e77b0d`. The three ownership files match round 3. The landed 16-file SHA-256 manifest is `7407962086617f6279fa71d35ca60332baec182ce59a35739b8b0fcafa644a93`, which differs from round 3. I checked the landed changes directly.

Live restore clones the queue. The bridge submits each pending order once before AI, retires attempted orders and republishes the affected state during output so folded snapshots agree with live state (`src/game/simulation/bridge/humanCommandBoundary.ts:101,169–190`, `src/game/simulation/bridge/bridgeStateAccessor.ts:175–192`). The step guard covers the accumulator and callbacks while allowing completed recorder snapshots (`src/game/simulation/commandTransfer.ts:14–42`, `src/game/simulation/createSimulationBridge.ts:300–339`).

Active exports capture detached pending orders. The unchanged writer stores the opening frame separately from later checkpoints (`src/game/recording/RecordingService.ts:119–130,250–273`). IndexedDB reads promote a replacement at the starting tick and remove its duplicate (`src/game/recording/IndexedDBMirrorReads.ts:228–238`). Both live and prior recordings can open that frame without advancing (`tests/replay/parkedRecordingExports.test.ts:103–133`).

Replay validates ownership even when no tick elapsed. Later inputs must pass admission. Ordinary recorded prefixes are checked while a fork can change its first submissions (`src/game/replay/createReplayAdvance.ts:33–62`). Replay clears the snapshot copy without resubmitting it (`src/game/simulation/bridge/systems/replayPendingCommandDrainSystem.ts:19–25`). Regressions cover foreign actors, newly converted units and one rejection for a missing actor (`tests/replay/parkedReplayValidation.test.ts:126–219`).

No material finding remains in these corrections. This was a static integration review. I did not rerun tests or inspect raw world calls outside the facade contract.

## Findings and disposition

No new findings.

## Verification

The release matches the three-file ownership digest in round 3. Its 16-file manifest differs, so that digest cannot certify all the shipped bytes. The integration reviewer and coordinator independently checked the revision and confirmed all 16 files stayed unchanged through `8922029f15cc31ccc2ac09418b56cfac37e77b0d`. The [release record](../plan.md) links the full game gates.

## Round outcome

Approved for the landed files. The historical round 3 report and its original coverage remain unchanged.
