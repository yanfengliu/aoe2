# Review 116: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/facades90.patch` has SHA-256 `33ca89aef2389cf1982d90f8d90e1f191455d873a04bb283eca01dc931296c5a`.

## Reviewers and coverage

Codex review_whole checked the regional portrait generation, visibility and ownership, selection updates and compatibility.

## Reports

### Codex review_whole

**Approved.** Work 156 round 116, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and 17 files in manifest SHA-256 `c674cfbdb4864bfaf37255e9b9b9de0e44b3cc63587cd10d226c44e6e04fc39d`. Comparing against pre90, including the WebP digest, reproduced patch SHA-256 `33ca89aef2389cf1982d90f8d90e1f191455d873a04bb283eca01dc931296c5a`.

No material findings. The card and renderer share the regional mapping and house coordinate hash. Only live projected entities supply the building and team layer. Loss of visibility clears the facade and marks the owner unknown. The replay bridge still masks hidden single selections. Delayed or missing art preserves the existing fallback, command identity and footprint.

Verified all 21 recorded art hashes and reviewed both six-town comparisons. Supplied logs show 38 and 40 focused passes in overlapping suites and 27 browser passes. Static review only. I ran no tests or generation.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The original two browser cases failed first. All 27 browser tests then passed, including checks on decoded team markings. The UI and renderer tests covered all 33 tiles and unseen selections. Two art runs matched by hash. Four controls showed no changed pixels. Each regional difference stayed within the portrait. One large window capture also differed on 42 panel edge pixels by up to four levels. A repeat of that scene isolated the intended 56 by 51 pixel region. TypeScript and lint passed.

## Round outcome

Approved.
