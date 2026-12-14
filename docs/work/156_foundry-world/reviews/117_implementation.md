# Review 117: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/workers91.patch` has SHA-256 `dc760d36f71dbc45d137d7eefce0f37c8cd0f76b6dcf79085f0b875e15a86e92`.

## Reviewers and coverage

Codex review_whole checked visible danger on remote jobs, claims and legacy commands.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 117, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and seven files in manifest SHA-256 `31c2cf5cd3d3745aad00e98a185323d4ffcc27781d6fa04c7e74408bce265ad2`. Comparing against pre91 reproduced patch SHA-256 `dc760d36f71dbc45d137d7eefce0f37c8cd0f76b6dcf79085f0b875e15a86e92`.

**F89 — The next construction decision can cut the retreat short.** `aiWorkerDanger.ts:29–41` claims a worker only on submission. Each decision gets fresh claims, and the builder fallback accepts an unclaimed worker on a move (`aiSystemGating.ts:139,166–184`). With no other available worker, the next affordable placement can replace the retreat well before arrival. In the danger fixture remove the local worker and give owner two 600 wood. Check for the original move and no builder order on the next decision, including after sight is lost. Renew the reservation for a standing return to this Town Center before the no-threat and standing-order skips, without reissuing the move. Allow building again after arrival.

The visible hostile, damage, civilian, destination and legacy guards otherwise look sound. Supplied logs show the original failure, 43 focused and three self-play passes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F89 | Fresh claims can lose a return trip when construction wants the only builder. | Accepted. | Exercise a second decision and maintain the reservation through arrival. |

## Verification

The new danger test failed before the fix. Forty-three focused tests, three extended self-play checks and fifteen paired games completed. The second-decision case is next.

## Round outcome

Changes requested for F89.
