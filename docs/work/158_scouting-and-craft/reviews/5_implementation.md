# Review 5 · Command recording and relic routes

## Target

Check exact tick writes for parked commands and forks. Verify that computer collectors can escape fire and use only what their side has seen. Preserve player orders and older recording behavior.

## Reviewers and coverage

Independent Codex reviewers inspected the specified revisions read-only. The coordinator ran the tests, inspector and matched games.

## Reports

### Codex trace_review

At `bfc9c4bf81cffbb7d5b55564e6ee42dc258db49f` the queue output preserves sparse writes in earlier recordings. The reviewer found no blocker and recommended checking exact differences after replacing a parked order on a fork.

### Codex collector_review

On the retreat change at `e4c21786d00131eb0221f0938df9910fb39fd27d` iterating the live unit collection could reverse simultaneous withdrawal orders after loading. The reviewer requested the same ordering for the live and restored lists. The recheck at `0af99d5d0744d305b04754b18f5a2dd774e3344e` confirmed the ordering correction and found two more cases. Losing sight on a short withdrawal could strand a Monk in range. A visible Castle reusing the ID of a hidden one could erase the old observation.

## Findings and disposition

The strict fork assertion shipped at `cdd1f6210d880174717fb406871fba54b342325a`. The test at `fe34bf4b0389028c871791e8137479da6d9a05f5` reverses collection order and compares the emitted orders. A longer match also exposed repeated returns into Castle range after losing sight. The computer now records observed defences on its own saved fog map. The test checks retreat, reloading, demolition outside sight and seeing the empty ground.

## Verification

At `0af99d5d0744d305b04754b18f5a2dd774e3344e` a fresh recording with player clicks, an invalid submission, checkpoints and saves agreed across all 1,280 transitions, nine segments and 69 submissions. The 45,000-tick game on the starting map delivered relics at ticks 31,738 and 33,239. One collector survived for the first seat and three for the second. No relic remained on the ground or in transit. In the same game before remembering threats, the second seat delivered one relic and no collector survived. Samples every 50 ticks from 17,500 onward went from 23 collector disappearances to 11. These samples from one match give only an estimate of losses.

## Round outcome

The first new regression stopped at x15 with eight cells to the Castle. The escape planner now considers remembered threats too (`360dce14ff0be3ea457fea892c458e6621bc8383`). The second reproduced on both seats with the real ID allocator. At `b4ac49c0bd1e425636587adbf6cfa3fbe6c93516` both retain the two plots through a reload and retire just the observation whose ground becomes visible. The 161 affected tests and 173 architecture checks passed. The inspector reproduced both orders and all 245 transitions across ten segments of the withdrawal recording. The memory slot changed at ticks 1,001 and 1,012.
