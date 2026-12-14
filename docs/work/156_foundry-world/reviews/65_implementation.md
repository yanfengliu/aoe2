# Review 65: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/crossing47.patch` has SHA-256 `117f18351e50df04a395aad6cb60f44e1008670eb78fbba830970f7b2f9ce626`.

## Reviewers and coverage

Codex review_whole checked live route identity, copies, eviction and old replay behavior.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 65, R10. No material findings. Both supplied hashes and all five manifest entries matched. Comparing the five files with pre47 reproduced patch SHA-256 `117f18351e50df04a395aad6cb60f44e1008670eb78fbba830970f7b2f9ce626`.

Current building and resource approaches isolate successes and failures by starting cell and revision. Unloaded workers can retry from the new shore. Actor generation, owner and type prevent stale routes after unit churn. Foreign worlds bypass caching and returned plans cannot mutate stored coordinates. I checked the 4,096-entry limits and traced the older failure precedence and ID keys through the schema 2 replay wiring.

Static review only. The supplied logs show five initial failures, then 49 narrow and 156 wider passing cases, including ferry, drop-off, traffic and Feudal stone coverage. I inspected the tests and lint log without running gates or experiments.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Five checks failed before the change. All 49 narrow checks passed afterwards. The wider 156 cases and lint passed, including historical failure eviction, AI stone gathering, drop-off, gates, convoys and ferry journeys.

## Round outcome

Approved.
