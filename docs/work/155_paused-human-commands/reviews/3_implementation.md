# Review 3: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/round3.patch` has SHA-256 `81bd2de740a2c86aa3d181f82200234be1ca8cd7b5f7069f553729e3f8003f2b`.

## Reviewers and coverage

Codex review_pause covered live and replay restoration, valid owner changes, missing actors and no-step recordings.

## Reports

The following reports are the reviewers’ own accounts.

### /root/review_pause

**Ownership finding resolved. No release blocker remains in the reviewed scope.** Independent probes at recording starts 0 and 3 rejected the opponent’s move before a replay swap and on direct save load. Missing actors produced one `unit_not_found` rejection. Owned actors executed once, and a foreign conversion target became controllable after conversion. Inspected both red failures and the 60/60 green log.

Base `73bb02632cd257be3f8cf084bdfb46e630952472`. Final SHA-256 manifests using the same sorted path method as before

- Three-file delta `4a060a5fb488ffb1746b3863940489d33be846c667b197b4bd607a9c672735b1`
- Full 16-file correction set `bbb5ad7d2406db69164d26375c2858577397a5d8f66ee9a01aac4c3319515158`

No edits or gates.

#### Review scope and provenance

I reconstructed this report from my original in-session handoff and recorded tool results. The scope and fingerprint details below supplement that handoff. I retained no patch or separate copy of the reviewed source. The digest identifies the reviewed bytes but cannot recover them.

This final independent recheck covered only the remaining ownership issue in the uncommitted aoe2 primary checkout on main. I inspected the three changed files and reran the no-step reproduction and positive controls in serial Node probes. The forged move was rejected by the replay controller, engine replay setup, direct replay world creation and live save hydration. The controller stayed live. For a missing or owned actor I checked the single submission result over two resumed ticks and the empty pending queue. I verified that a foreign target could be converted, saved, restored and moved after becoming player-owned. I inspected `tmp/work155-review-ownershipred.log` and `tmp/work155-review-ownershipgreen.log` supplied by the integration owner. The 60-test result comes from the supplied log. No browser, external action or broader review was performed.

The first command fingerprints the three files rechecked. The second identifies the full set of 16 files from the previous recheck, including the three updates. Both run from the repository root in zsh.

```zsh
shasum -a 256 src/game/simulation/bridge/humanCommandBoundary.ts src/game/replay/createReplayAdvance.ts tests/replay/parkedReplayValidation.test.ts | LC_ALL=C sort -k 2 | shasum -a 256
shasum -a 256 src/game/simulation/{commandTransfer,createSimulationBridge,bridge/{bridgeSnapshotSystem,bridgeStateAccessor,humanCommandBoundary,systems/replayPendingCommandDrainSystem}}.ts src/game/recording/{RecordingService,IndexedDBMirrorReads}.ts src/game/replay/{createReplayAdvance,loadCurrentSession,loadPriorSession}.ts src/ui/replay/replayLoadDialog.ts tests/{replay/{recordingBoundaries,parkedRecordingExports,parkedReplayValidation},ui/replayLoadDialog}.test.ts | LC_ALL=C sort -k 2 | shasum -a 256
```

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F4 | [Terminal admission](#reports) | Resolved. Save hydration and replay reject a foreign actor. | Keep conversion and missing-actor controls. |

## Verification

Both failures turned green in a 60-test run. Independent probes confirmed entry at ticks zero and three. The broader round3 patch retains the corrected command boundary alongside integration work.

## Round outcome

No remaining release blocker within this scope. Integrated verification still applies.
