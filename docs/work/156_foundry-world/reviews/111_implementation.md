# Review 111: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/notes87.patch` has SHA-256 `a54218db47f4796fec0642c86d4b4795e2f36a70c0c8210112dd3bf1b77f5bb3`.

## Reviewers and coverage

Codex review_whole checked warning lifetimes, cargo and wait readings, CLI output and status.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 111, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and seven files in manifest SHA-256 `a778383f87a1d23643aad5a6937141d6f48fa92ffbe3b5b52e3d8dec31e99c36`. Comparing against pre87 reproduced patch SHA-256 `a54218db47f4796fec0642c86d4b4795e2f36a70c0c8210112dd3bf1b77f5bb3`.

**F86 — A recording that ends during confinement loses the last observation.** `movementWarningNotes.ts:45–50` advances past every span at `tick >= end`. The oracle closes a span both on departure and at the last recorded tick while still confined (`pinnedUnitsOracle.ts:407–417`). In the CLI fixture at `movementWarningNotes.test.ts:52–56`, move the only gain to `ticks[1499] = step(1500, carrying(1))`. The same stationary worker goes from 0 to 1, yet the note says “no comparable cargo updates”. A peak wait in that final diff also disappears. Include the final observation when the recording ends with the same unit still inside. Keep actual exits, removals and replacements excluded, including those at the last tick. Cover both endings without changing the violation or exit code.

After removing note suffixes, both supplied reports matched the original headers and all 133 rows in order. None of the 115 movement spans ended at the recording boundary. Identity checks, missing cargo resets and severity counts otherwise look sound. Supplied logs show 57 passes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F86 | At the end of an unfinished trip, the final observation is missing. | Accepted. | Include that sample while the same worker remains in the same span. Test departures, removals and replacement at the recording boundary. |

## Verification

All 57 tests passed on the first implementation. Comparison with the two long recordings kept all 133 original rows. Neither recording covered the reported case.

## Round outcome

Changes requested for F86.
