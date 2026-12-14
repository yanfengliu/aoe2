# Review 144: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/rings115.patch` has SHA-256 `5c44ab95c5386f41ac8a99af8dc55e3efae1779077bb1d624cd2a0a2ecdc72d3`.

## Reviewers and coverage

Codex review_whole checked depth order for ground rings, meters and the drag rectangle on both shading paths, coverage behind a wall, memory, invalidation and disposal.

## Reports

### Codex review_whole

**Approved.** Work 156 round 144, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all nine paths and manifest SHA-256 `640de982c6156ac5fbc663269e404a10ac6d2866512b71915561ec5655adef00`. Comparison against pre115 reproduced patch SHA-256 `5c44ab95c5386f41ac8a99af8dc55e3efae1779077bb1d624cd2a0a2ecdc72d3`.

No material findings. Software rings retain opaque depth testing and precede the translucent, depth-writing shadow mesh. Meters and marquee keep their later order. Mapped sunlight uses the original single draw. Mode changes invalidate a reused frame, both layers reset and dispose, counts include both, and remembered entities remain excluded.

The supplied WebGL probe restored gold and cyan from 23 and 22 sectors to 128 each, with a solid wall still hiding 64. Logs show 256 unit and 46 browser passes, with no type or lint diagnostics. Static review only. No tests or builds run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

256 focused tests and 46 browser cases passed. Under 28 overlapping projected shadows a WebGL draw went from 23 gold and 22 cyan sectors visible out of 128 to all 128, with 64 behind a half-width wall. Of 17 screenshot pairs, ten were identical. A repeat isolated a changing farm thumbnail in the attack view. Remaining deltas followed ground rings. Type and lint checks passed.

## Round outcome

Approved.
