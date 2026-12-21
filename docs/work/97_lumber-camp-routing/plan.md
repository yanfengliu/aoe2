# lumber-camp-routing

Status: active
Owner: Unknown (historical record; original ownership remains in the imported records)
Created: Unknown (historical record; the allocated ID records migration order)
Updated: 2026-12-21

## Problem and outcome

This entry groups the existing records for lumber-camp-routing. The imported documents retain the authored plans, findings and outcomes. This migration makes no new implementation or approval claim.

## Scope

- [docs/threads/current/lumber-camp-routing/2026-09-01/DESIGN.md](historical/threads/current/lumber-camp-routing/2026-09-01/DESIGN.md)
- [docs/threads/current/lumber-camp-routing/2026-09-01/REVIEW.md](reviews/0_legacy.md)

## Approach

Preserve existing work-unit grouping and every imported source. Review numbers use deterministic natural source-path order; the original paths retain the previous dates, stages and round identities. Unknown cross-stage timing is not presented as chronology.

## Acceptance criteria

- Preserve substantive source text and dissent.
- Record source provenance and verify imported file digests.
- Repair local Markdown link targets whose location changed.

## Implementation steps

The original planning documents linked above contain the historical implementation steps. This migration imported and checked their files; it did not repeat or approve the original work.

## Outcome

**2026-12-11 · [Work 156](../156_foundry-world/plan.md).** The wood supply on larger Islands openings changed. The new reserve trees are reachable, and all eight players saw combat in the 24,000-tick run. Camp placement still needs its own coastal safety check. The earlier owner-one reading remains open.

The September 5 status in the retained review leaves the owner-1 boot-map reading open. The camp-siting candidate was never retried. The shipped walk-field changes did not establish the original search outcome.

The September 8 documentation migration preserves this open disposition and its source-backed maintenance date. It did not perform the outstanding product work or renew freshness. Original ownership remains as recorded in the retained source.

The current legacy thread remains the live owner record during consolidation; the active status and dated disposition above agree with that unchanged source. This import does not restart or complete its product task. Future work on this objective updates this permanent plan and the retained active thread together until its owner closes the transition.

## Status audit 2026-10-10

Read-only audit at `861d7a1a`: the retained owner review (last changed in `bc0a0bf1`) records no retry through September 22; its September 10 addenda require a new baseline after placement and economy changes. The register still retains the September 5 owner-1 observation (freeze 0.4 -> 0.7; longest 1,430 -> 4,201 ticks). Shipped walk-field work is recorded, but this audit ran no simulation and establishes neither current regression nor resolution. Keep active; next acceptance step is to re-baseline the protected map and characterise the owner-1 carriers with the maintained live/replay instruments before deciding retry or closure.

## Status audit 2026-11-04

Read-only record audit at `180e894c` for [work 138](../138_worktree-retirement/plan.md) M2a. Still open, and nothing was retried. No commit since the 2026-10-10 audit (`4bc8b2c1`) touched this plan or its thread, and the devlog, changelog and register record no camp-siting retry and no re-baseline of the boot map. What moved under it: fifteen releases shipped since that audit's v0.3.243 (v0.3.244 to v0.3.258). They include changes to gathering (v0.3.258: a gatherer whose node runs out continues to the same kind within five tiles, and returns to its assigned node after delivery), to foundations and placement (v0.3.252, v0.3.254, v0.3.258) and to civilization bonuses (v0.3.248, v0.3.253, v0.3.255). The September 5 owner-1 reading (`frozen` 0.4 to 0.7 per sample; longest freeze 1,430 to 4,201 ticks) was taken on v0.3.205. Still open: that reading and the decision to retry or close the camp-siting candidate. The next step is unchanged and now has to run on current main: re-baseline the boot map with `npm run ai:gather-walk` (45,000 ticks), characterise the owner-1 carriers, then decide retry or closure against the original disqualifiers. This audit ran no simulation, so it establishes neither a regression nor a resolution.

## Status 2026-11-04 (work 141 M2a-1, v0.3.264)

A camp-siting retry was measured by work 141 and not landed, so this plan stays open; the thread's status line of the same date has the numbers. DE's Lumber Camp rule (Promisory buildings.per 2172-2187 and 2711-2723), bounded by DE's `sn-camp-max-distance` of 30, sent `coastal`'s owner 2 lumberjacks past owner 1's Town Center once their home woodline ran out: 83 villagers lost, 80 under owner 1's arrows, against 2. Safe-first targeting checks the destination, not the route. Work 106's queue carries both cards (work 141): gatherers walk past enemy defences, and DE's Lumber Camp rule waits on that. The September 5 owner-1 reading is still open, and the re-baseline above still has to run.

## Status 2026-12-21 (work 161)

A full woodcutter without a drop-off can now finish the queued Lumber Camp, deposit the load and return to work. A queued House waits for the chosen tree. Checked the first and last load and compared both paths at 1920 by 1080. The choice of camp location stays open.
