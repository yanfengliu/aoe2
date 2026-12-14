# Review 2: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Some initial diffs were superseded before a patch was retained. The fingerprints and reconstructed reports below identify those inspections but cannot recover the earlier inputs. The final integration requires a separate review on preserved inputs.

## Reviewers and coverage

Codex review_pause rechecked F0 through F4 by exercising the bridge, recording service and replay paths.

## Reports

The following reports are the reviewers’ own accounts.

### /root/review_pause

**R10 recheck — four findings resolved, one ownership case remains.**

**Medium — no-step recordings bypass actor ownership.** `src/game/replay/createReplayAdvance.ts:40–55` skips all initial-frame admission checks. `src/game/simulation/bridge/humanCommandBoundary.ts:85–88,164–166` hydrates by shape and submits through generic engine validators. In `auto-aggro-idle-militia-in-vision-fixture`, I recorded a paused move without advancing and changed only its initial `unitId` to the enemy spearman. `enterReplay` accepted it. Saving the replay and resuming for one tick moved that opponent to `(12,19)`. The equivalent tick-1 terminal edit now fails correctly. Reject present, foreign-owned actors in initial human queues while retaining the existing late-rejection path for missing actors. Add a no-step regression alongside `parkedReplayValidation.test.ts:124`.

**Verified independently** with serial Node probes. Folded snapshots matched live and replay state after initial/intermediate moves and monk cancellation. Twelve nested execution/diff attempts were refused across two ticks while both periodic snapshots succeeded. Active, file and IndexedDB exports preserved input at ticks 0, 3 and 5, including a recording starting at 3. Ordinary and synthetic live-world prefix mismatches failed. Actual forks reopened after drops/replacements, and a deleted actor generated one late rejection. An elapsed recording with zero payloads retained its terminal input in `snapshotAtTick`, with the existing engine restriction on forward playback.

Base `73bb02632cd257be3f8cf084bdfb46e630952472`. The 16 requested correction files’ manifest remained `65350b984f80d375356e167aa3261aaf050d9d359f199392d3588d1cab5d869c` using `shasum -a 256 <files> | LC_ALL=C sort -k 2 | shasum -a 256`. Inspected all three red logs and the 230/230 green log. No edits, gates, browser or external actions.

#### Review scope and provenance

I reconstructed this report from my original in-session handoff and recorded tool results. The scope and fingerprint details below supplement that handoff. I retained no patch or separate copy of the reviewed source. The digest identifies the reviewed bytes but cannot recover them.

I independently rechecked the corrections to my five original findings and their regression coverage in the aoe2 primary checkout on main. I used the installed engine and an in-memory IndexedDB implementation for the probes. I inspected the logs `tmp/work155-review-{fold,exportsred,forkred,allfocus}.log` supplied by the integration owner. The 230-test result comes from the supplied log. Concurrent movement, AI and unrelated work were outside the recheck.

The complete file list and fingerprint recipe use zsh brace expansion from the repository root.

```zsh
shasum -a 256 src/game/simulation/{commandTransfer,createSimulationBridge,bridge/{bridgeSnapshotSystem,bridgeStateAccessor,humanCommandBoundary,systems/replayPendingCommandDrainSystem}}.ts src/game/recording/{RecordingService,IndexedDBMirrorReads}.ts src/game/replay/{createReplayAdvance,loadCurrentSession,loadPriorSession}.ts src/ui/replay/replayLoadDialog.ts tests/{replay/{recordingBoundaries,parkedRecordingExports,parkedReplayValidation},ui/replayLoadDialog}.test.ts | LC_ALL=C sort -k 2 | shasum -a 256
```

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Stale consumed queue](#reports) | Resolved by the tick delta repair. | Folded snapshots match. |
| F1 | [Active export](#reports) | Resolved by detached terminal serialization. | Rechecked with parked moves. |
| F2 | [Reentrancy](#reports) | Resolved by holding the guard until step exit. | Rechecked callbacks. |
| F3 | [Counterfactual fork](#reports) | Resolved for drop and replacement. | Rechecked both edits. |
| F4 | [Terminal admission](#reports) | Partially resolved. Initial recordings without steps still let a foreign order through. | Check the initial actor owner against the restored state, including save hydration. |

## Verification

Replayed live and folded snapshots. Reproduced the ownership escape and added two failing regressions.

## Round outcome

One admission issue remained. Recheck ownership without rejecting a legitimate change of control.
