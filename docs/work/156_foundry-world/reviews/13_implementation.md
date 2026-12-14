# Review 13: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/opt9b.patch` has SHA-256 `5c760f56982d6c9cf59c7dea03be5d1b363c8a4e5ee8050a309d701d9a079a3b`.

## Reviewers and coverage

Codex review_cache checked candidate order at map edges, occupancy and formation queries, exploratory and remembered tiles, minimap refresh and texture lifetime.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_cache

**Approved within scope.** I found no material issue in spiral selection, the minimap redraw changes or ground packing and upload. I reviewed main `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/opt9b.patch` (SHA-256 `5c760f56982d6c9cf59c7dea03be5d1b363c8a4e5ee8050a309d701d9a079a3b`). This supersedes opt9 and includes the four-byte texture comparison. All 12 files matched their patch post-images before and after my checks. The seven source files matched the retained opt9 source too.

- **Movement.** An independent bounded breadth-first search agreed with the production visit order on every one of 83,521 edge configurations, covering all combinations of zero through sixteen cells available in each direction. All 24,137,569 positions matched. Separately, 370 comparisons against the earlier integrated source agreed on clipped lists, returned positions, 5,596 group slots and 95,753 occupancy calls in order. I varied preferred positions, capacity, whole-cell blockers and the unit to ignore. Walk and formation searches preserve their tie order.
- **Presentation.** I varied visibility, map size, player, tick, terrain and building positions across 1,100 draws, including repeated projections, reversals, in-place changes to ordinary lists, remembered immutable terrain, duplicate tile entries, backing loss, resizes, camera changes and pulsing warnings. The minimap matched the archived implementation across 121,928 composited drawing operations and the exposed viewport and warning data. Every ground texture byte and the count of cells re-encoded agreed with a fresh pack and a direct byte comparison. Previous returned images stayed intact. All 157 trial ground updates restored the earlier texture after rollback and accepted the new upload on retry.
- **Bounds.** I read the focused tests and inspected both paths through the HUD controller and ground owner. The fast path relies on the documented immutability of remembered terrain. Repacking still scans the cell arrays on a new projection. The write count measures changed texels, not total CPU work. I used serial local Node checks and the archived build9 source as the comparison. I did not run a browser, full test suite, builds or CI. Pixel comparisons and timings belong to the integration run. I made no checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

The independent traversal check covered 83,521 edge configurations and 24,137,569 ordered positions. The browser comparison matched all 1,296,000 pixels of each of six 1440 by 900 GPU views between the first integrated build and the optimization. The maps covered the opening, a scout, the alternate look, cover, a town at tick 24000 and a landing. In the earlier busy eight-player comparisons the callback means at the end fell from about 9.2–9.4 ms to 8.4–8.6 ms. These measurements apply to the controlled run on this machine.

## Round outcome

Accepted. Keep the mutable-input fallback. Scanning the cells in a fresh terrain projection is still required.
