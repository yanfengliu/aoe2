# Review 61: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/wakes44.patch` has SHA-256 `77bc87b8c72bccfadcdfc22af2d124117e92d50bf8e0f7c08160afe71a7c0fc8`.

## Reviewers and coverage

Codex review_whole checked the wake renderer, terrain visibility, marker buffers, teardown and tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 61, R10. Both supplied hashes matched. Reconstructing all ten files from pre44 reproduced patch SHA-256 `77bc87b8c72bccfadcdfc22af2d124117e92d50bf8e0f7c08160afe71a7c0fc8`.

**F72. Wake clipping shifts one cell near an integer coordinate.** In `src/rendering/foundry/ShipWakes.ts` lines 166–174 and 189–199, both masks use the floor of the incoming double. Line 31 takes the fractional part of the Float32 anchor. With only (1,1) visible, pass a merchant cog at (1.99999999, 1.5), heading zero, scale .397. The CPU sets bit 12 for (1,1). The GPU receives (2,1.5) and reads that bit over (2,1). This can paint over land or hidden water and remove the visible portion. Use one precision for the anchor and both mask origins, or supply the origin explicitly. Exercise an off-centre position that rounds across the boundary. The existing browser probe always centres the ship at (1.5,1.5).

No other material issues found in fade, motion, marker growth, reuse or disposal. I reviewed the captures and supplied 832 renderer, 11 browser and 6 software passes plus the two 256-case GPU logs. Static review only. No tests executed.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F72 | Float32 rounding can put the visibility mask a tile away from the wake. | Accepted. | Round the centre before addressing the water and shroud masks. |

## Verification

Initial tests exposed an absent draw and the pixel probe caught the quad facing away. Verified 832 renderer tests, 11 native browser tests, 6 software browser tests, 26 views, integrated build and lint. All 256 sampled orientations on both graphics paths preserved the correct pixels. The later near-integer probe exposed 781,055 mismatches.

## Round outcome

Changes requested for F72.
