# Review 106: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/harvest81.patch` has SHA-256 `d406826917310553c0611f80fa0dc4410655cd151aa955e63cbaadd52051d870`.

## Reviewers and coverage

Codex review_whole checked the harvest projection, draw ranges, picking and fog in live play and replays.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 106, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 16 targets in manifest SHA-256 `dfc8ec255196f86d66329df35ac92b79758dfeef15d73657f44a4aa0100c06a5`. Comparing against pre81 reproduced patch SHA-256 `d406826917310553c0611f80fa0dc4410655cd151aa955e63cbaadd52051d870`.

**F84. A retained selection reveals harvesting outside sight.** Select a player 1 bush being gathered in replay, switch to player 2 with no sight of that patch and advance playback. `ReplayController.ts:148–158` retains the reference. `makeReplayBridge.ts:256–265` hides only absent units. `selectionStateOps.ts:294–296,312–313` and `selectionEntityDetails.ts:78` keep supplying live amounts to `selectionPanel/render.ts:225–242`. The card still shows the exact falling supply. A live selection losing sight has the same issue. This card path predates the patch but conflicts with the new §14.1 requirement. Hide the card or its amount and inventory for missing or remembered bushes, preserve the underlying reference and test loss, hidden harvest and return to sight. The new fog test leaves the scout selected.

All three full baked meshes retain the previous triangles and packed vertices. Each reduced index range uses a contiguous vertex prefix. The cache distinguishes shortened geometry, picking reads the actual slot, and memory uses the full shape. All nine paired saves and three recorded digests match. Supplied logs show 860 unit and 31 browser passes plus focused fog and invalidation checks. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F84 | A retained resource selection reports supply beyond sight. | Accepted. A hidden card can still give away a harvest. | Check live and replay perspectives at the public selection read, preserve references for return and verify through playback. |

## Verification

Two consecutive rebuilds matched all twelve hashes. Three games produced the same nine saves and checkpoint digests. Browser and geometry checks failed before implementation. The fix passed 860 unit checks, 31 browser cases, then 20 focused projection checks including a new scout and saved fog example. All 14 final renders reproduced after separating the shape choice from the renderer. Type checking and focused lint passed.

## Round outcome

Repair F84 and return for focused review.
