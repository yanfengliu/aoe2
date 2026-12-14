# Review 121: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/hulls95.patch` has SHA-256 `4cb23abbc4e9823de269e6f5d463102b6b5f579adecb8dcf33098d9014c265ea`.

## Reviewers and coverage

Codex review_whole checked hull response to waves, oar and flag attachment, wake timing, fog and replay.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 121, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all ten files in manifest SHA-256 `fa0d78d1c17dc4cb6e839dbd3a5883980929e4ca23b30171c26fa2ca3b35df56`. Comparison with pre95 reproduced patch SHA-256 `4cb23abbc4e9823de269e6f5d463102b6b5f579adecb8dcf33098d9014c265ea`.

**F90.** `src/rendering/foundry/shipSection.ts:50–54` rebuilds a live ship with uniform scale. `modelShape.ts:75–79` gives a Galleon a vertical scale of 1.105 × its horizontal scale. `WorldModels.ts:206–226` drops that height only while afloat, so the ship grows 10.5% at the start of its sinking pose. The projected hull retains the original proportions. A tier-two elite pennant also gets a vertical scale of 0.553 / 1.07 instead of 0.553. Preserve the separate vertical scale in the hull matrix and draft limit. Check all three matrix column lengths on a posed upgraded hull, its loss pose and the elite pennant.

The supplied logs show 82 focused and three browser passes. The cross-section checks allow this scale error. No further material findings in blade timing, fish, visibility or replay. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F90 | The wave transform drops the extra height of upgraded ships. | Accepted. The change also shrinks their flags and lets the hull grow as it sinks. | Preserve the fitted height and pin the size of every ship and its flag. |

## Verification

The 82 targeted checks and three browser cases passed. They had not compared the upright dimensions of every vessel against its fit.

## Round outcome

Changes requested for F90.
