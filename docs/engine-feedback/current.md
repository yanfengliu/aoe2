# Engine feedback

## Current verdict

The local game uses the retained **civ-engine 2.13.1** distribution in [the engine pin](../../scripts/civ-engine-pin.json) and the linked **voxel 1.2.0** package. This December 12 audit covered the complete previous list against the installed distributions, public contracts and game call sites. The [October inventory](../work/106_de-parity-orchestration/snapshots/engine-feedback-disposition-1001.md) supplies the E numbers. [Historical evidence](./past.md) keeps the measurements, earlier release status and original reproductions, including profiles on a different Voxel release. No earlier timings are attributed to this install.

Keep the simulation on civ-engine. Record producer gaps here and use its public surface in the game. Changes in [work 155](../work/155_paused-human-commands/plan.md) and [work 156](../work/156_foundry-world/plan.md) below describe the local checkout. Hosted acceptance is separate.

## Current engine asks

- **E01 and E20 · JSON validation and state scanning.** In `dist/component-store.js`, strict writes still validate the component and semantic writes fingerprint it. The faster validator reduces the cost. `dist/world-tick.js` also fingerprints state at tick start and again for unmarked slots at diff time to observe in-place mutation. These checks have different jobs. Profile the current release before changing policy. A useful opt-in would allow an immutable slot to skip rescans while preserving ordinary validation, failure reporting, replacement, deletion, reinsertion and recorder results.
- **E02 · Tick diffs.** `world-tick.js` builds the diff for every tick. A recorder, debugger or subscriber can need it even in a headless game. A lazy path would have to preserve their observable results and the tick’s error and metrics behavior.
- **E04 · Chosen route on reload.** A* in `pathfinding.js` selects by total estimated cost and accepts a predecessor only for a strictly lower cost. Another shortest route can win when a move is recomputed from an intermediate cell. The game’s transient cache in `moveDestinationSearch.ts` is tied to the current world and structural revision. A general suffix guarantee would need explicit graph, cost and passability assumptions. Reaching the same final cell or matching a later checkpoint is insufficient proof. The old [work 107](../work/107_replay-movement-parity/plan.md) proposal is separate.
- **E18 · Stationary vision.** `visibility-map.js` still recomputes a dirty player’s set from all sources. A counted incremental update or a static layer with shared exploration would help. The game uses `layeredVisibilityMap.ts` and `visibilitySlots.ts` to avoid restamping a base as units move. Preserve union, exploration, owner changes, slot ordering and saved data.
- **RenderAdapter diff cost.** Selected invalidation is in use. `render-adapter.js` still copies both reference maps before processing changed IDs. A changed-ID snapshot must also handle invalidation, deletion, entity reuse and listener failure. The game’s `renderMetricsCapture.ts` separately counts living entities. The last completed tick’s metrics can be stale while constructing the first frame.
- **Voxel ingestion and upload.** A complete batch still incurs key validation in `core/snapshot-validation.js`, per-slot packing in `core/paged-instance-batch.js` and per-slot matrix and color writes in `three/instanceBatchPresenter.js`. A retained-key reorder and block transfer for full ranges would help. Keep range updates for sparse changes. The game reuses immutable lanes, sends safe deltas and keeps translucent draw order. The built-in renderer expands projected shadow wedges as one ordered triangle stream. The ordinary adapter and injected runtimes still expose the complete instance batch.

## Producer support and remaining game checks

| Inventory | Current disposition |
| --- | --- |
| E03 | `World.precheckCommand` shipped in 2.9. Work 155 uses it in `humanCommandBoundary.ts`. Accepted human orders wait in the game’s schema 3 queue until the next live tick. Save and replay tests cover the pause window. |
| E05, E07 | Natural draws a continuous textured plane, including blended boundaries, with no Voxel terrain chunks. Elevation remains a shading cue. Global fractional scale exists. Raised surfaces would also require contact, bounds and picking proofs. No demonstrated need for a new chunk API. |
| E06 | `OccupancyBinding.occupy` gained `blocksMovement: false` in 2.10. The game still records walkable placements separately. Before combining them, prove equivalent claim ordering, resource overlap, unit slots and overflow for farms, fish traps and foundations. |
| E08 | Covered models share an ordered posed and rigid draw, with stencil when available and a fallback without it. This handles the game’s overlap problem without a private material decorator. No claim of a general Voxel transparency API. |
| E09, E10 | 2.11 added `createOccupancyBindingDebugProbe`. The bounded probe in `unitTrafficDebug.ts` supplies the selected unit’s traffic report. Tests include replay perspective and loss of visibility. |
| E11, E13 | The 2.6.1 FileSink reader consumes bounded chunks and can iterate lazily. Single-file game exports, the largest record and a fully materialized bundle have separate memory costs. Work 156 shares repeated values privately and returns isolated inspection results. Export size remains a constraint. |
| E12 | The 2.9.1 API documentation marks `applyTickDiff` as internal. The game’s internal-helper test protects the public import boundary. |
| E14 | 2.12 provides `gridDistanceField` with reverse multi-source traversal and source indices. The game has distinct walking-distance and drop-off searches. Compare blocked starts, ties, reachability, movement cost and cache invalidation before sharing either. |
| E15 | The synchronous `advance` callback shipped in 2.6. `replay-inspect-lib.mjs` and `playtest-self-improve-lib.mjs` use the bridge-aware replay advance. `runPlaytest.ts` still owns the live loop and runs `bridge.step`. |
| E16, E19 | Live export horizons have been supported since 1.1.4. Source and explored-cell ordering caches shipped in 2.8.2. Preserve the earlier retirements. |
| E17 | 2.13 supports fractional sight centers. The four integer sources in `buildingVisionSources.ts` still match existing recordings and vision slots. Changing the stored sources is a compatibility decision. |
| E21 | `runMetrics` accepts an iterable. The game uses `compareMetricsResults`. Define useful denominators on real bundles and measure peak memory before migrating a corpus to FileSink directories. |
| E22 | Coverage reporting shipped in 2.5. The local replay inspector checks missing intervals and uncovered tails. Distinguish partial agreement, a gap in coverage and an actual mismatch. |
| E23 | The 2.9.1 documentation clarifies live component references. A mutation alone need not publish a write. `patchComponent` publishes changes but offers no rollback for a callback that throws. The game now publishes work-state changes explicitly and compares ordered replay checkpoints. |

## Current recommendation

Keep engine adoption, measured game performance and recording compatibility as separate checks. Re-run the affected world and compare ordered state before attributing a cost or a behavior to a new version.
