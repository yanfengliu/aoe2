# Review 112: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/last87.patch` has SHA-256 `aaa24065c82dfa144bac231bef13a63b3a534d7ed45f97a36d3639b70864e36e`.

## Reviewers and coverage

Codex review_whole checked F86 against the movement scan and the end-of-recording cases.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F86 resolved.** Work 156 round 112, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all four files in manifest SHA-256 `80e539bfbe91fd85f89ddb84cee3e5f6dd1b99b09a9a6a289a106ca296fe70ae`. Comparing against pre87c reproduced patch SHA-256 `aaa24065c82dfa144bac231bef13a63b3a534d7ed45f97a36d3639b70864e36e`.

The final cargo and wait samples now count for an ongoing lifetime inside the box. The oracle counts every position write after the anchor except the departure. Comparing that count excludes a last-step exit under either radius. Removal and replacement close the window before sampling. The CLI test preserves the separate high finding and exit status.

Both original report pairs were byte-identical. Supplied logs show the two expected failures followed by 62 passes. Static F86 recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F86 | Last sample during confinement. | Resolved. | Use the last observation for a continuing interval and the existing count of movements to distinguish a final exit. |

## Verification

Two failures reproduced first. All 62 tests then passed across four suites including the CLI test with a separate high finding. Both reports matched the prior augmented reports byte for byte. Type checking and lint passed.

## Round outcome

Approved.
