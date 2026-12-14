# Review 64: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/lanes46.patch` has SHA-256 `237d0e64ac3adecf63adab79bcd74bf1f011c72806318b57c050423f5f3fe701`.

## Reviewers and coverage

Codex review_whole checked the tick index, late attempts, owner separation and the closed-jam rule.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 64, R10. No material findings. Both supplied hashes matched. Reconstructing the two files against pre46 reproduced patch SHA-256 `237d0e64ac3adecf63adab79bcd74bf1f011c72806318b57c050423f5f3fe701`.

The index preserves sorted, tick-start owner and position records. Participation and headings still reflect later attempts, including moves on open ground. Closed jams retain every active branch and use the same progress clocks, election and relief callback. Origin reservations and blocked crossing checks remain owner-specific. The first narrow lane incurs one linear indexing pass per tick. Later queries inspect local occupants. Open terrain timings were essentially flat. The 7× result applies to the synthetic 512-unit jam.

Static review only. I checked the differential and saved-game harnesses, logs for 388,944 matching calls and 25 focused passes, and 290 matching save checkpoints across the first five completed regions. Other comparisons were pending. I did not run gates.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

All 25 focused tests and lint passed. After running the benchmark in the required maintenance window, 388,944 mixed movement calls gave identical decision and transform traces. A second run of nine paired samples on Node 24 and Apple M5 measured 14.66 to 2.06 ms per tick for 512 movers in narrow lanes, 1.20 to 1.21 ms on open ground with 400. The integrated comparison matched all 417 save checkpoints over 26,449 ticks and eight scenarios. Aggregate simulation time changes ranged from 5.82 percent less to 0.02 percent more. Static review completed while the other scenarios ran.

## Round outcome

Approved.
