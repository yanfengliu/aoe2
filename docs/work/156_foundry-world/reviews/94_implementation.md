# Review 94: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/buffers69.patch` has SHA-256 `17a2f15ba3ae6f3b95b9947a54f2f61817b27cbd280eb4527059cc6b1255cae3`.

## Reviewers and coverage

Codex review_whole checked buffer ownership, isolation, water animation, delta admission and epoch transitions.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 94, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all ten files in manifest SHA-256 `7a48bebddb2b06a91e466ba3876ad606c6ec2ae91dc3ff35c29fd7b52d109de1`. Comparison against pre69 reproduced patch SHA-256 `17a2f15ba3ae6f3b95b9947a54f2f61817b27cbd280eb4527059cc6b1255cae3`.

No material findings. Only the built-in runtime opts into borrowing. Changed batches, including water membership or phase changes, replace retained arrays. Earlier snapshots stay intact. Reset clears the base and batches, and a changed epoch or chunks on either side require full admission. Default and injected paths keep detached buffers. Terrain already bypasses raised-entity hit preparation.

Tests exercise mutation isolation, old frames, epoch reset, real delta admission and both chunk transitions. Supplied logs show 816 rendering and 13 browser passes. All three paired 144-frame runs match on ordered data hashes and operation counts with fewer fresh typed-array bytes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The build, targeted lint, 816 unit checks and 13 browser checks passed. Four scenes and two further camera views matched, apart from the live replay timestamp. Across 432 measured frames accepted data hashes and delta operations matched. The allocation reduction is repeatable. Unprofiled 14-second pairs at 0.9–1.1 CPUs busy differed by at most 0.2 FPS. Shorter runs under varying load had larger differences in both directions.

## Round outcome

Approved.
