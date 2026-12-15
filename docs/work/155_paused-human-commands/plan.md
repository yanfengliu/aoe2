# Preserve admitted human commands across paused saves

Status: complete
Owner: Codex
Created: 2026-11-08
Updated: 2026-12-15

## Problem and outcome

A fresh engine 2.9.0 probe confirms an accepted human move is held only in the engine's nonpersistent queue: pause/save/load loses it without advancing tick 0. Preserve admitted human intentions across saves and recording boundaries while maintaining FIFO human-before-AI ordering.

## Scope

The owner explicitly approved schema 3 and queued human commands on 2026-11-07, accepting the concrete design and its compatibility/submission-timing bounds. This supplements the earlier scoped AoE2 approval; permanent policy remains unchanged. The implementation is integrated on main with work 156. Raw bridge.world submissions, steps and transactions stay outside the facade guarantee.

## Approach

Use a separately persisted human FIFO of detached existing command payloads, immediate engine precheck for facade admission, and actual engine submission immediately before each eligible live tick, before the existing AI/agent queue. Keep AI supersession out of the human queue. Save only flushes/serializes; it never drains or ticks. Missing legacy human queues default empty. Recording captures actual submission once; replay consumes recorded submissions and clears the persisted human shadow without submitting it again. The compatibility decision and exact lifecycle bounds are in design.md; an independent read-only investigation is retained in reviews/0_plan.md.

## Acceptance criteria

- [x] Owner approved schema 3 and queued human commands on 2026-11-07.
- [x] Every human command facade covered; accepted/rejected intent, ordering, shift queues, AI eviction, races, payload isolation and repeated paused save/load are tested.
- [x] Recorder start before/between/after admission and execution, snapshots, replay/scrub and legacy recording state are equivalent without duplicate commands.
- [x] Fresh malformed-save, old-schema and reentrant-boundary checks prove the documented limits.
- [x] Exact independent review, full verification, receipt, audits, push to main and terminal hosted checks.

## Implementation steps

- [x] Reproduce the defect through public bridge methods and inspect all command/recording boundaries.
- [x] Complete the compatibility proposal and obtain the owner's persistent-format decision.
- [x] Implement with tests first and complete independent review.
- [x] Verify and deliver together with work 156.

## Outcome

The new save format carries a detached queue of admitted human orders. They run once, in order, before AI on the next live step. Loading schema 1 or 2 gives an empty human queue. A schema 3 save requires a reader that supports it. Human command replay uses the recorded submissions. The game does not resend the snapshot's copy during a seek.

Codex replay implemented the facade changes. Codex review_pause checked snapshots, forks, checkpoints, owner validation and terminal ticks in the three implementation reviews. Repairs include holding an admitted order across a terminal scrub and rejecting foreign actors at the command boundary. Targeted bridge and replay tests passed. [Integration review 4](reviews/4_integration.md) checked the actual 16 released files because their combined digest differed from the local review. The three ownership files matched.

The changes shipped with [work 156](../156_foundry-world/plan.md) in v0.4.0 at `b4f1e7b20a16fa8258e06fb0ba2a9907571fb3ad`. The full verification receipt for `15a93342503582ea1e32f556ea1c51aae6a03d50` records both suites passing on a clean tree with no gaps. [CI](https://github.com/yanfengliu/aoe2/actions/runs/49603174633) and the [playtest corpus](https://github.com/yanfengliu/aoe2/actions/runs/49603174708) also passed at that revision.
