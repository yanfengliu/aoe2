# Review 7: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/cli2.patch` has SHA-256 `22c4ce45b4c4035c68263909de1f3250eff9883506d5e53866432e7bb84f9b37`.

## Reviewers and coverage

Codex review_pause rechecked F14–F17 with corrupted and ordinary exports, including two commands of the same type in one tick.

## Reports

The following reports are the reviewers’ own accounts.

### review_pause

I rechecked work 156 on aoe2 main `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/cli2.patch` (SHA-256 `22c4ce45b4c4035c68263909de1f3250eff9883506d5e53866432e7bb84f9b37`). The working blobs for `scripts/replay-inspect.mjs`, `scripts/replay-inspect-lib.mjs` and `tests/scripts/replayInspect.test.ts` matched the patch before and after the probes.

#### Material finding

**A mixed acceptance and rejection on one tick can still produce a false PASS.** In `scripts/replay-inspect-lib.mjs:133–189`, the submission and execution rows are checked against each other. The engine discards replayed submission outcomes and strips execution sequence IDs. Two moves of the same type can therefore exchange outcomes undetected.

I extended the stale-unit fixture at `tests/scripts/replayInspect.test.ts:212–228` with a second queued move for a live villager. At tick 3 the restored orders yielded `unit_not_found` for actor 99999 and `accepted` for the villager. I exchanged the two recorded result objects, kept each row's sequence and reassigned the single execution to the missing actor's sequence. Both the authentic and altered recordings returned 0 with PASS and complete coverage (3,4]. In a second recording with direct submissions, exchanging only the two payloads also passed.

A probe using `world.onCommandResult` in the replay world factory observed the reversed outcomes even while engine `selfCheck().ok` remained true. During verification, compare observed type, acceptance and code by tick and submission order to the sequence-sorted recorded rows. Isolate the observer from detail and sample seeks, and allow replay counters to restart at each checkpoint. Add the mixed pair as a passing control and a failing mutation. I would withhold strict verification sign-off until this is covered.

#### Corrections confirmed

The stale positive end now exposes the uncovered final tick and permits the fully checkpointed parked run. Incomplete evidence stayed persisted-bound. Conflicting checkpoints, duplicate or absent event evidence, late executions, missing results, rejected orders linked directly to executions and sole out-of-range submissions all failed. Conflicting samples were suppressed. Backwards sequence chronology and swapped same-tick execution IDs failed. Reversed command storage, nonzero initial IDs, genuine rejection, legacy sampling, terminal gestures and valid parked orders worked. Detail defaults and invalid seeks behaved correctly. An earlier event difference took precedence over a later invalid execution.

#### Limits

A deleted middle rejection left IDs 1 and 3 and still passed. The chronology check enforces monotonic time, without proving every submission was retained. I did not establish that all supported sources promise contiguous IDs. I used static review and serial in-process Node probes with SessionRecorder worlds and the streamed parser reading virtual file bytes. No suite, gates, browser or corpus run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F24 | [Exchanged outcomes](#reports) | Accepted. An execution without its original sequence can appear to match another command. | Observe live command results during the verification pass. Compare ordered results including rejection codes and missing rows. |

## Verification

An altered mixed rejection and acceptance still passed the first round of verification. The observer is scoped to verification, separate from seeks.

## Round outcome

Test both submission paths and recheck mixed outcomes.
