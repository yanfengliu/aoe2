# Review 109: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/spending85.patch` has SHA-256 `b80471606a3c927c10c40b50b097eefaab92038d7a8c9fbf925aaf466550a233`.

## Reviewers and coverage

Codex review_whole checked the building decision, funding, Market target, exemptions, legacy replay handling and test evidence.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 109, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all eight targets in manifest SHA-256 `99d328694de3203dc72b45bd332cfa82cbb412a1c21709e16bd490d90bd6d4a0`. Comparing against pre85 reproduced patch SHA-256 `b80471606a3c927c10c40b50b097eefaab92038d7a8c9fbf925aaf466550a233`.

No material findings. The existing build order chooses the project and records the first unaffordable price for the Market before the deferral. Placed farms count toward demand. Only completed farms count toward the two-farm floor. Deferral requires the civilization’s research price plus 50 food and stops for qualified players, including Khmer. Schema 2 replay passes the legacy flag through to the phase and skips the new rule.

The supplied logs show the original premature farm purchase and 21 subsequent passes. The paired report shows four earlier Castle Ages and 26 unchanged outcomes. The pending-farm and legacy branches were checked in source. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | Clarified that the extra farm check adds the food reserve to the price. |

## Verification

The focused decision test observed the unwanted purchase before the change. All 21 focused tests passed afterward. The local self-play audit matched all 15 pairs of scenario digests. All eight file digests matched the reviewed input.

## Round outcome

Approved.
