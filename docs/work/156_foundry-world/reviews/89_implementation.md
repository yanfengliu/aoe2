# Review 89: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/stance65.patch` has SHA-256 `be160e6067f9b37d1be1b48e0012c3387b19e8a9442eb08d80e71346d07270b5`.

## Reviewers and coverage

Codex review_whole checked held work positions, target validity, lifetime, model playback and rendering tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 89, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. Verified all six files in manifest SHA-256 `6e92e977ccfff8d12d877f350fe7653589c7048ff323105370db78e2c00313f4`. Comparison against pre65 reproduced patch SHA-256 `be160e6067f9b37d1be1b48e0012c3387b19e8a9442eb08d80e71346d07270b5`.

**F80. The released miner can start another swing.** `src/rendering/displayedWork.ts:49–54` gives the same one-tick grace to stationary delivery and stationary cessation with no verb or target. At `src/rendering/foundry/WorldModels.ts:185–189,235–240` the finishing verb restores full clip weight for a stationary miner and continues sampling twice the advancing work phase even at zero workWeight. Across inactive samples 11 to 11.75 in `tests/rendering/workerDirection.test.ts:104–124` this advances the looping pose by 75/450 of a cycle. A miner near the end can begin the next stroke, contrary to §14.5. The test checks only the upstream weight and `tests/rendering/worldModels.test.ts:42–70` counts props. Keep the tool and footing but hold the last sampled pose or limit recovery to the existing stroke. Check the hand socket or atlas across a phase wrap, resumption and release.

Visibility, generation, attack precedence, rewind and pause guards otherwise look sound. Presentation data stays separate from recorded state. Supplied renderer log reported 810 passes and the seven timing examples reduced worst extra displacement from 0.320 to 0.031. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F80 | The hand kept animating on the stationary delivery tick even after an explicit Stop. | Accepted. The earlier test counted props and missed a phase rollover. | Freeze the last pose and test the hand transform in the next round. |

## Verification

810 renderer tests passed. The first control run differed by one green value at one HUD pixel. An immediate repeat was exact. Ten before and after captures checked footing, with ten more for tool continuity.

## Round outcome

Changes requested. See the next round for the hand pose.
