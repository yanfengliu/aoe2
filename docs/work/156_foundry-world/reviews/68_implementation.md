# Review 68: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/allies49b.patch` has SHA-256 `df049f98f58581a036b5e2232caaa60f442c3d268832a4ba3d184c91ca01a7ff`.

## Reviewers and coverage

Codex review_whole checked the order of shared tiles, map fallbacks and temporary memory.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 68, R10. No material findings. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and both manifest entries matched. Diffing the files against pre49b reproduced patch SHA-256 `df049f98f58581a036b5e2232caaa60f442c3d268832a4ba3d184c91ca01a7ff`.

The projector appends first occurrences in ally order to a fresh, unique home list. It clears the per-projector buffer separately for each shared visible or explored union. The buffer is capped at 65,536 bytes. Larger maps, plain engine maps and width mismatches retain the Set path. The no-allies case returns the home list directly.

Static review only. The tests cover repeated and reordered allies, first and last cells, removals and both sides of the size cutoff. Supplied logs show 51 checks passing and 6,767 comparison frames. I verified all six screenshot pairs were byte-identical by hash. I ran no tests or experiments.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

All 51 tests passed, as did lint, build and the 6,767 randomized frame comparisons. Six pairs of browser images had zero changed pixels. Combining visible and explored cells used 4.34% of simulation CPU time before and 1.90% after in an eight-player Islands profile. In three interleaved runs under background Chrome load, 7,070 ticks gave identical save and frame data at 112 checkpoints. Whole-step time varied from 2.51% less to 1.81% more, within the noise floor.

## Round outcome

Approved.
