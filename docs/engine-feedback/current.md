# Engine feedback

## Current verdict

The game uses **civ-engine 2.15.8** from [the retained distribution](../../scripts/civ-engine-pin.json). The December 17 checks used the linked **voxel 1.3.0** locally. CI builds [its pinned Voxel revision](../../.github/voxel-commit) separately. The [October inventory](../work/106_de-parity-orchestration/snapshots/engine-feedback-disposition-1001.md) supplies the E numbers. [Historical evidence](./past.md) keeps the measurements, earlier release status and original reproductions, including profiles on a different Voxel release. No earlier timings are attributed to this install.

Keep the simulation on civ-engine. It runs the world, pathfinding and visibility and records and checks sessions. The game supplies its own orders, rules, sight ownership and replay clock. [Work 158](../work/158_scouting-and-craft/plan.md) covers the integration. [Engine work 91](https://github.com/yanfengliu/civ-engine/commit/eb3b741bac6a83356a296e401c710337b2975d9f) records the profiles and checks.

## Current engine asks

- **E01 and E20 · JSON validation and state scanning.** Strict writes still validate and semantic changes still use fingerprints. Version 2.15.7 reduced validation costs on shallow objects while keeping both state scans for in-place changes. Five paired game runs against 2.15.5 reduced the two-player median from 5.14 to 4.79 ms per tick and the four-player median from 7.16 to 6.26 ms with matching saves. One four-player pair was slower. Profile again before proposing an immutable-slot shortcut. Preserve unmarked changes, replacements, deletions, errors and recorded order.
- **E02 · Tick diffs.** `world-tick.js` builds the diff for every tick. A recorder, debugger or subscriber can need it even in a headless game. A lazy path would have to preserve their observable results and the tick’s error and metrics behavior.
- **E04 · Chosen route on reload.** A* in `pathfinding.js` selects by total estimated cost and accepts a predecessor only for a strictly lower cost. Another shortest route can win when a move is recomputed from an intermediate cell. The game’s transient cache in `moveDestinationSearch.ts` is tied to the current world and structural revision. A general suffix guarantee would need explicit graph, cost and passability assumptions. Reaching the same final cell or matching a later checkpoint is insufficient proof. The old [work 107](../work/107_replay-movement-parity/plan.md) proposal is separate.
- **E18 · Stationary vision.** `visibility-map.js` still recomputes a dirty player’s set from all sources. A counted incremental update or a static layer with shared exploration would help. The game uses `layeredVisibilityMap.ts` and `visibilitySlots.ts` to avoid restamping a base as units move. Preserve union, exploration, owner changes, slot ordering and saved data.
- **Voxel ingestion and upload.** A complete batch still incurs key validation in `core/snapshot-validation.js`, per-slot packing in `core/paged-instance-batch.js` and per-slot matrix and color writes in `three/instanceBatchPresenter.js`. A retained-key reorder and block transfer for full ranges would help. Keep range updates for sparse changes. The game reuses immutable lanes, sends safe deltas and keeps translucent draw order. The built-in renderer expands projected shadow wedges as one ordered triangle stream. The ordinary adapter and injected runtimes still expose the complete instance batch.

## Producer support and remaining game checks

| Inventory | Current disposition |
| --- | --- |
| RenderAdapter | Resolved. The adapter now takes previous references for affected IDs before callbacks. In a sparse 10,000-entity benchmark the median fell from 1.46 to 0.012 ms. This isolates the adapter. Game-level entity counts in `renderMetricsCapture.ts` have separate cost. |
| E03 | `World.precheckCommand` shipped in 2.9. Work 155 uses it in `humanCommandBoundary.ts`. Accepted human orders wait in the game’s schema 3 queue until the next live tick. Save and replay tests cover the pause window. |
| E05, E07 | Natural draws a continuous textured plane, including blended boundaries, with no Voxel terrain chunks. Elevation remains a shading cue. Global fractional scale exists. Raised surfaces would also require contact, bounds and picking proofs. No demonstrated need for a new chunk API. |
| E06 | `OccupancyBinding.occupy` gained `blocksMovement: false` in 2.10. The game still records walkable placements separately. Before combining them, prove equivalent claim ordering, resource overlap, unit slots and overflow for farms, fish traps and foundations. |
| E08 | Covered models share an ordered posed and rigid draw, with stencil when available and a fallback without it. This handles the game’s overlap problem without a private material decorator. No claim of a general Voxel transparency API. |
| E09, E10 | 2.11 added `createOccupancyBindingDebugProbe`. The bounded probe in `unitTrafficDebug.ts` supplies the selected unit’s traffic report. Tests include replay perspective and loss of visibility. |
| E11, E13 | The streamed FileSink reader and the game’s own single-file reader solve different problems. Hold the original diff tick apart from writable sections. Work 158 found that copying whole tick diffs for timeline validation retained about 1.7 GB extra on a 36,099-tick game. The CLI now releases inspected sections after each comparison. In two local traces of the same file, peak process memory fell from 2,788 to 2,257 MiB with identical findings. Input size, the largest record and fully expanded data still bound memory. |
| E12 | The 2.9.1 API documentation marks `applyTickDiff` as internal. The game’s internal-helper test protects the public import boundary. |
| E14 | 2.12 provides `gridDistanceField` with reverse multi-source traversal and source indices. The game has distinct walking-distance and drop-off searches. Compare blocked starts, ties, reachability, movement cost and cache invalidation before sharing either. |
| E15 | The synchronous `advance` callback shipped in 2.6. `replay-inspect-lib.mjs` and `playtest-self-improve-lib.mjs` use the bridge-aware replay advance. `runPlaytest.ts` still owns the live loop and runs `bridge.step`. |
| E16, E19 | Live export horizons have been supported since 1.1.4. Source and explored-cell ordering caches shipped in 2.8.2. Preserve the earlier retirements. |
| E17 | 2.13 supports fractional sight centers. The four integer sources in `buildingVisionSources.ts` still match existing recordings and vision slots. Changing the stored sources is a compatibility decision. |
| E21 | `runMetrics` accepts an iterable. The game uses `compareMetricsResults`. Define useful denominators on real bundles and measure peak memory before migrating a corpus to FileSink directories. |
| E22 | Coverage alone cannot show that replay accepted the same commands. The current game inspector checks range, gaps, submission outcomes, execution, events and state. `--trace` adds the first differing field per changed tick. Strict checks catch extra state writes even when stored values agree. In work 158 three such differences were empty human queues published by the live game. Keep them visible during debugging. |
| E23 | The 2.9.1 documentation clarifies live component references. A mutation alone need not publish a write. `patchComponent` publishes changes but offers no rollback for a callback that throws. The game now publishes work-state changes explicitly and compares ordered replay checkpoints. |

## Current recommendation

Keep engine adoption, measured game performance and recording compatibility as separate checks. Re-run the affected world and compare ordered state before attributing a cost or a behavior to a new version.
